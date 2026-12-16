import { CommonModule } from '@angular/common';
import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LEGACY_2003_ELECTORS } from './data/audit-2003.data';
import { PART_205_ELECTORS } from './data/part-205.data';
import { PART_206_ELECTORS } from './data/part-206.data';
import { Elector, Gender, VoterStatus } from './core/models/elector.model';
import { ElectorAuditMatch, LegacyElectorRecord } from './core/models/audit.model';

type Language = 'hi' | 'en';
type SortMode = 'serial' | 'house';
type AppTab = 'roll' | 'households' | 'audit' | 'sections';
type ActivePart = 'combined' | '205' | '206';

interface HouseholdRow {
  key: string;
  houseNo: string;
  partNumber: Elector['partNumber'];
  sectionId: string;
  electors: Elector[];
}

interface HouseholdRowBuilder extends HouseholdRow {
  houseNumbers: Set<string>;
}

interface SectionAnalytics {
  key: string;
  partNumber: Elector['partNumber'];
  sectionId: string;
  total: number;
  male: number;
  female: number;
  voted: number;
  turnoutPercent: number;
}

interface WhatsAppConsent {
  phone: string;
  consentedAt: string;
}

function isWhatsAppConsent(value: unknown): value is WhatsAppConsent {
  return (
    typeof value === 'object' &&
    value !== null &&
    'phone' in value &&
    typeof value.phone === 'string' &&
    'consentedAt' in value &&
    typeof value.consentedAt === 'string'
  );
}

@Component({
  selector: 'app-root',
  imports: [CommonModule, FormsModule],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  protected readonly title = 'Election & Polling Station Management';
  protected readonly language = signal<Language>('hi');
  protected readonly activePart = signal<ActivePart>('combined');
  protected readonly activeTab = signal<AppTab>('roll');
  protected readonly searchText = signal('');
  protected readonly sectionFilter = signal('All');
  protected readonly genderFilter = signal('All');
  protected readonly ageFilter = signal('All');
  protected readonly statusFilter = signal('All');
  protected readonly sortMode = signal<SortMode>('serial');
  protected readonly currentPage = signal(1);
  protected readonly pageSize = 20;

  protected readonly electors = signal<Elector[]>(
    [...PART_205_ELECTORS, ...PART_206_ELECTORS].map((elector) => ({ ...elector })),
  );

  protected history: Elector[][] = [];
  protected future: Elector[][] = [];

  protected readonly legacyRecords: LegacyElectorRecord[] = LEGACY_2003_ELECTORS;
  protected readonly statusOptions: VoterStatus[] = [
    'unverified',
    'confirmed',
    'voted',
    'shifted',
    'deceased',
    'duplicate',
  ];

  protected readonly statusLabels: Record<VoterStatus, { hi: string; en: string }> = {
    unverified: { hi: 'असत्यापित', en: 'Unverified' },
    confirmed: { hi: 'सत्यापित', en: 'Confirmed' },
    voted: { hi: 'मतदान किया', en: 'Voted' },
    shifted: { hi: 'स्थानांतरित', en: 'Shifted' },
    deceased: { hi: 'मृत', en: 'Deceased' },
    duplicate: { hi: 'डुप्लीकेट', en: 'Duplicate' },
  };

  protected readonly sectionLabels: Record<string, string> = {
    '1': '1–हरदी (1–Hardi)',
    '2': '2–अमौली (2–Amauli)',
    '3': '3–हरदी धर्मदादी टोला (3–Hardi Dharmdadi Tola)',
    '4': '4–हरदी बेलवातर टोला (4–Hardi Belwatar Tola)',
  };

  protected readonly partElectors = computed(() => {
    const activePart = this.activePart();
    return activePart === 'combined'
      ? this.electors()
      : this.electors().filter((elector) => elector.partNumber === activePart);
  });

  protected readonly maleCount = computed(
    () => this.partElectors().filter((elector) => elector.gender === 'M').length,
  );

  protected readonly femaleCount = computed(
    () => this.partElectors().filter((elector) => elector.gender === 'F').length,
  );

  protected readonly thirdGenderCount = computed(
    () => this.partElectors().filter((elector) => elector.gender === 'T').length,
  );

  protected readonly sections = computed(() =>
    [...new Set(this.partElectors().map((elector) => elector.sectionId))].sort(
      (a, b) => Number(a) - Number(b),
    ),
  );

  protected readonly filteredElectors = computed(() => {
    const query = this.searchText().trim().toLowerCase();
    let result = this.partElectors().filter((elector) => {
      const matchesQuery =
        !query ||
        elector.nameHi.toLowerCase().includes(query) ||
        elector.nameEn.toLowerCase().includes(query) ||
        elector.epicNo.toLowerCase().includes(query) ||
        elector.houseNo.toLowerCase().includes(query);
      const matchesSection =
        this.sectionFilter() === 'All' || elector.sectionId === this.sectionFilter();
      const matchesGender = this.genderFilter() === 'All' || elector.gender === this.genderFilter();
      const matchesStatus = this.statusFilter() === 'All' || elector.status === this.statusFilter();
      let matchesAge = true;
      if (this.ageFilter() === '18-29') matchesAge = elector.age >= 18 && elector.age <= 29;
      if (this.ageFilter() === '30-49') matchesAge = elector.age >= 30 && elector.age <= 49;
      if (this.ageFilter() === '50-69') matchesAge = elector.age >= 50 && elector.age <= 69;
      if (this.ageFilter() === '70+') matchesAge = elector.age >= 70;
      return matchesQuery && matchesSection && matchesGender && matchesStatus && matchesAge;
    });

    result = [...result].sort((a, b) =>
      this.sortMode() === 'house'
        ? a.houseNo.localeCompare(b.houseNo, undefined, { numeric: true }) ||
          a.serialNo - b.serialNo
        : a.serialNo - b.serialNo,
    );
    return result;
  });

  protected readonly totalPages = computed(() =>
    Math.max(1, Math.ceil(this.filteredElectors().length / this.pageSize)),
  );

  protected readonly pagedElectors = computed(() => {
    const start = (this.currentPage() - 1) * this.pageSize;
    return this.filteredElectors().slice(start, start + this.pageSize);
  });

  protected readonly householdRows = computed(() => {
    const groups = new Map<string, HouseholdRowBuilder>();
    for (const elector of this.partElectors()) {
      const house = elector.houseNo.trim() || 'घर नं. नहीं';
      const numericHouse = /^(\d+)(.*)$/.exec(house);
      const baseHouse = numericHouse?.[1] ?? house;
      const key = `${elector.partNumber}:${elector.sectionId}:${baseHouse}`;
      const group = groups.get(key) ?? {
        key,
        houseNo: baseHouse,
        partNumber: elector.partNumber,
        sectionId: elector.sectionId,
        electors: [],
        houseNumbers: new Set<string>(),
      };
      group.electors.push(elector);
      group.houseNumbers.add(house);
      groups.set(key, group);
    }
    return [...groups.values()]
      .map(({ houseNumbers, ...group }) => ({
        ...group,
        houseNo: [...houseNumbers]
          .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
          .join('/'),
      }))
      .sort(
        (a, b) =>
          Number(a.sectionId) - Number(b.sectionId) ||
          a.houseNo.localeCompare(b.houseNo, undefined, { numeric: true }),
      );
  });

  protected readonly auditMatches = computed<ElectorAuditMatch[]>(() => {
    const currentByEpic = new Map<string, Elector>();
    for (const elector of this.partElectors()) {
      const epicKey = this.normalizeEpic(elector.epicNo);
      if (epicKey && !currentByEpic.has(epicKey)) {
        currentByEpic.set(epicKey, elector);
      }
    }

    const matches: ElectorAuditMatch[] = [];
    for (const legacyElector of this.legacyRecords) {
      const epicKey = this.normalizeEpic(legacyElector.epicNo);
      const currentElector = epicKey ? currentByEpic.get(epicKey) : undefined;
      if (!currentElector) continue;

      const ageGapYears = currentElector.age - legacyElector.age2003;
      const ageGapValid = ageGapYears === 24;
      const legacyHouse = this.normalizeHouseNo(legacyElector.houseNo);
      const currentHouse = this.normalizeHouseNo(currentElector.houseNo);
      const houseNoChanged = Boolean(legacyHouse && currentHouse && legacyHouse !== currentHouse);
      const nameChanged =
        this.normalizeName(legacyElector.nameEn) !== this.normalizeName(currentElector.nameEn);
      const relativeNameChanged =
        this.normalizeName(legacyElector.relativeNameEn) !==
        this.normalizeName(currentElector.relativeNameEn);
      const issues: ElectorAuditMatch['issues'] = [];

      if (!ageGapValid) issues.push('age-gap');
      if (houseNoChanged) issues.push('house-changed');
      if (nameChanged) issues.push('name-changed');
      if (relativeNameChanged) issues.push('relative-changed');

      matches.push({
        id: `${legacyElector.id}-${currentElector.id}`,
        currentElector,
        legacyElector,
        matchStatus: 'matched',
        age2027: currentElector.age,
        age2003: legacyElector.age2003,
        ageGapYears,
        ageGapValid,
        houseNoChanged,
        relativeNameChanged,
        nameChanged,
        issues,
      });
    }
    return matches;
  });

  protected readonly auditMissingEpic = computed(() =>
    this.legacyRecords.filter((legacy) => !legacy.epicNo),
  );

  protected readonly sectionStats = computed<SectionAnalytics[]>(() => {
    const groups = new Map<
      string,
      { partNumber: Elector['partNumber']; sectionId: string; electors: Elector[] }
    >();
    for (const elector of this.partElectors()) {
      const key = `${elector.partNumber}:${elector.sectionId}`;
      const group = groups.get(key) ?? {
        partNumber: elector.partNumber,
        sectionId: elector.sectionId,
        electors: [],
      };
      group.electors.push(elector);
      groups.set(key, group);
    }

    return [...groups.entries()]
      .map(([key, group]) => {
        const { partNumber, sectionId, electors } = group;
        const total = electors.length;
        const voted = electors.filter((elector) => elector.status === 'voted').length;
        return {
          key,
          partNumber,
          sectionId,
          total,
          male: electors.filter((elector) => elector.gender === 'M').length,
          female: electors.filter((elector) => elector.gender === 'F').length,
          voted,
          turnoutPercent: total ? Math.round((voted / total) * 100) : 0,
        };
      })
      .sort(
        (a, b) =>
          a.partNumber.localeCompare(b.partNumber) ||
          Number(a.sectionId) - Number(b.sectionId),
      );
  });

  protected readonly ageCohorts = computed(() => {
    const electors = this.partElectors();
    const cohorts = [
      {
        id: 'young',
        label: '18–25 Years (Young / First-Time Voters)',
        color: '#0ea5e9',
        includes: (age: number) => age >= 18 && age <= 25,
      },
      {
        id: 'working',
        label: '26–40 Years (Youth & Working Cohort)',
        color: '#5145e5',
        includes: (age: number) => age >= 26 && age <= 40,
      },
      {
        id: 'middle',
        label: '41–59 Years (Middle-Age Cohort)',
        color: '#f59e0b',
        includes: (age: number) => age >= 41 && age <= 59,
      },
      {
        id: 'senior',
        label: '60+ Years (Senior Citizens / वरिष्ठ नागरिक)',
        color: '#059669',
        includes: (age: number) => age >= 60,
      },
    ];

    return cohorts.map(({ includes, ...cohort }) => {
      const count = electors.filter((elector) => includes(elector.age)).length;
      return {
        ...cohort,
        count,
        percentage: electors.length ? Math.round((count / electors.length) * 100) : 0,
      };
    });
  });

  protected formOpen = false;
  protected slipOpen = false;
  protected festivalDraftOpen = false;
  protected greetingElector: Elector | null = null;
  protected selectedSlip: Elector | null = null;
  protected saveMessage = '';
  protected festivalName = '';
  protected festivalMessage =
    'Dear {{name}}, wishing you and your family a joyful {{festival}}!\nप्रिय {{name}}, आपको और आपके परिवार को {{festival}} की हार्दिक शुभकामनाएँ!';
  protected festivalCopyStatus = '';
  protected greetingFestival = '';
  protected greetingMessage = '';
  protected greetingOptIn = false;
  protected greetingConsentSaved = false;
  protected greetingStatus = '';
  protected savedGreetingConsents: Record<string, WhatsAppConsent> = {};
  protected formPart: Elector['partNumber'] = '205';
  private readonly greetingConsentStorageKey = 'polling-station.whatsapp-consents.v1';

  protected formVoter = {
    houseNo: '',
    nameHi: '',
    nameEn: '',
    relation: 'F',
    relativeNameHi: '',
    relativeNameEn: '',
    gender: 'M' as Gender,
    age: 18,
    epicNo: '',
  };

  protected selectPart(partNumber: ActivePart): void {
    this.activePart.set(partNumber);
    this.sectionFilter.set('All');
    this.currentPage.set(1);
  }

  protected setLanguage(language: Language): void {
    this.language.set(language);
  }

  protected setTab(tab: AppTab): void {
    this.activeTab.set(tab);
  }

  protected openFestivalDraft(): void {
    this.festivalCopyStatus = '';
    this.festivalDraftOpen = true;
  }

  protected closeFestivalDraft(): void {
    this.festivalDraftOpen = false;
  }

  protected festivalPreview(): string {
    return this.festivalMessage
      .replace(/\{\{name\}\}/g, '[name]')
      .replace(/\{\{festival\}\}/g, this.festivalName.trim() || '[festival]');
  }

  protected hasWhatsAppNumber(value: string | null | undefined): boolean {
    return this.normalizeWhatsAppPhone(value) !== null;
  }

  protected openHouseholdGreeting(elector: Elector): void {
    this.greetingStatus = '';
    this.savedGreetingConsents = this.readSavedGreetingConsents();
    this.greetingElector = elector;
    this.greetingFestival = this.festivalName;
    this.greetingMessage = this.festivalMessage;

    const phone = this.normalizeWhatsAppPhone(elector.mobileNo);
    const consent = this.savedGreetingConsents[elector.id];
    this.greetingConsentSaved = Boolean(phone && consent?.phone === phone);
    this.greetingOptIn = this.greetingConsentSaved;
  }

  protected closeHouseholdGreeting(): void {
    this.greetingElector = null;
    this.greetingStatus = '';
  }

  protected householdGreetingPreview(): string {
    return this.greetingMessage
      .replace(/\{\{name\}\}/g, this.greetingElector?.nameEn ?? '[name]')
      .replace(/\{\{festival\}\}/g, this.greetingFestival.trim() || '[festival]');
  }

  protected canOpenWhatsAppGreeting(): boolean {
    return Boolean(
      this.greetingElector &&
        this.normalizeWhatsAppPhone(this.greetingElector.mobileNo) &&
        this.greetingOptIn &&
        this.greetingFestival.trim() &&
        this.greetingMessage.trim(),
    );
  }

  protected openWhatsAppGreeting(): void {
    const elector = this.greetingElector;
    const phone = this.normalizeWhatsAppPhone(elector?.mobileNo);
    if (!elector || !phone) {
      this.greetingStatus = 'A valid mobile number is not available for this elector.';
      return;
    }
    if (!this.greetingOptIn) {
      this.greetingStatus = 'Confirm the elector opted in before opening WhatsApp.';
      return;
    }
    if (!this.greetingFestival.trim() || !this.greetingMessage.trim()) {
      this.greetingStatus = 'Enter a festival and greeting message first.';
      return;
    }

    const existingConsent = this.savedGreetingConsents[elector.id];
    const consent =
      existingConsent?.phone === phone
        ? existingConsent
        : { phone, consentedAt: new Date().toISOString() };
    const updatedConsents = { ...this.savedGreetingConsents, [elector.id]: consent };
    try {
      window.localStorage.setItem(
        this.greetingConsentStorageKey,
        JSON.stringify(updatedConsents),
      );
    } catch (error) {
      console.error('Unable to save WhatsApp consent in local storage.', error);
      this.greetingStatus = 'Consent could not be saved in this browser; WhatsApp was not opened.';
      return;
    }

    this.savedGreetingConsents = updatedConsents;
    this.greetingConsentSaved = true;
    const url = `https://wa.me/${phone}?text=${encodeURIComponent(this.householdGreetingPreview())}`;
    const whatsappWindow = window.open(url, '_blank');
    if (!whatsappWindow) {
      this.greetingStatus =
        'Consent was saved, but the browser blocked WhatsApp. Allow pop-ups and try again.';
      return;
    }

    whatsappWindow.opener = null;
    this.greetingStatus = 'WhatsApp opened. Review the greeting and press Send there.';
  }

  protected revokeWhatsAppConsent(): void {
    const elector = this.greetingElector;
    if (!elector) return;

    const updatedConsents = { ...this.savedGreetingConsents };
    delete updatedConsents[elector.id];
    try {
      window.localStorage.setItem(
        this.greetingConsentStorageKey,
        JSON.stringify(updatedConsents),
      );
    } catch (error) {
      console.error('Unable to revoke WhatsApp consent from local storage.', error);
      this.greetingStatus = 'Consent could not be removed from this browser.';
      return;
    }

    this.savedGreetingConsents = updatedConsents;
    this.greetingConsentSaved = false;
    this.greetingOptIn = false;
    this.greetingStatus = 'Saved WhatsApp consent was removed from this browser.';
  }

  private readSavedGreetingConsents(): Record<string, WhatsAppConsent> {
    try {
      const saved = window.localStorage.getItem(this.greetingConsentStorageKey);
      if (!saved) return {};
      const parsed: unknown = JSON.parse(saved);
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
        throw new Error('Saved WhatsApp consent data has an invalid format.');
      }

      const consents: Record<string, WhatsAppConsent> = {};
      for (const [electorId, value] of Object.entries(parsed)) {
        if (!isWhatsAppConsent(value)) continue;
        const phone = this.normalizeWhatsAppPhone(value.phone);
        if (phone) consents[electorId] = { phone, consentedAt: value.consentedAt };
      }
      return consents;
    } catch (error) {
      console.error('Unable to read WhatsApp consent from local storage.', error);
      this.greetingStatus =
        'Saved consent could not be read; confirm opt-in again before opening WhatsApp.';
      return {};
    }
  }

  private normalizeWhatsAppPhone(value: string | null | undefined): string | null {
    if (!value) return null;
    const digits = value.replace(/\D/g, '');
    if (/^\d{10}$/.test(digits)) return `91${digits}`;
    if (/^91\d{10}$/.test(digits)) return digits;
    if (value.trim().startsWith('+') && /^[1-9]\d{7,14}$/.test(digits)) return digits;
    return null;
  }

  protected async copyFestivalDraft(): Promise<void> {
    if (!navigator.clipboard?.writeText) {
      this.festivalCopyStatus = 'Clipboard access is unavailable. Select and copy the preview manually.';
      return;
    }

    let timeoutId: number | undefined;
    try {
      await Promise.race([
        navigator.clipboard.writeText(this.festivalPreview()),
        new Promise<never>((_, reject) => {
          timeoutId = window.setTimeout(
            () => reject(new Error('Clipboard request timed out.')),
            2000,
          );
        }),
      ]);
      this.festivalCopyStatus = 'Draft copied to clipboard.';
    } catch (error) {
      console.error('Unable to copy festival greeting draft.', error);
      this.festivalCopyStatus = 'Could not copy the draft. Select and copy the preview manually.';
    } finally {
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
    }
  }

  protected setSearch(value: string): void {
    this.searchText.set(value);
    this.currentPage.set(1);
  }

  protected setSection(value: string): void {
    this.sectionFilter.set(value);
    this.currentPage.set(1);
  }

  protected setGender(value: string): void {
    this.genderFilter.set(value);
    this.currentPage.set(1);
  }

  protected setAge(value: string): void {
    this.ageFilter.set(value);
    this.currentPage.set(1);
  }

  protected setStatus(value: string): void {
    this.statusFilter.set(value);
    this.currentPage.set(1);
  }

  protected setSort(mode: SortMode): void {
    this.sortMode.set(mode);
  }

  protected previousPage(): void {
    this.currentPage.update((page) => Math.max(1, page - 1));
  }

  protected nextPage(): void {
    this.currentPage.update((page) => Math.min(this.totalPages(), page + 1));
  }

  protected changeStatus(elector: Elector, status: VoterStatus): void {
    if (elector.status === status) return;
    this.saveSnapshot();
    this.electors.update((records) =>
      records.map((record) => (record.id === elector.id ? { ...record, status } : record)),
    );
  }

  protected markVoted(elector: Elector): void {
    this.changeStatus(elector, elector.status === 'voted' ? 'confirmed' : 'voted');
  }

  protected householdVotedCount(household: HouseholdRow): number {
    return household.electors.filter((elector) => elector.status === 'voted').length;
  }

  protected householdStatusLabel(elector: Elector): string {
    switch (elector.status) {
      case 'voted':
        return 'Voted';
      case 'confirmed':
        return 'BLO Verified';
      case 'shifted':
        return 'Shifted';
      case 'deceased':
        return 'Deceased';
      case 'duplicate':
        return 'Duplicate';
      default:
        return 'Not Voted';
    }
  }

  protected markHouseholdVoted(household: HouseholdRow): void {
    const electorIds = new Set(
      household.electors
        .filter((elector) => elector.status !== 'voted')
        .map((elector) => elector.id),
    );
    if (electorIds.size === 0) return;

    this.saveSnapshot();
    this.electors.update((records) =>
      records.map((elector) =>
        electorIds.has(elector.id) ? { ...elector, status: 'voted' } : elector,
      ),
    );
  }

  private saveSnapshot(): void {
    this.history.push(this.electors().map((elector) => ({ ...elector })));
    if (this.history.length > 50) this.history.shift();
    this.future = [];
  }

  protected undo(): void {
    const snapshot = this.history.pop();
    if (!snapshot) return;
    this.future.push(this.electors().map((elector) => ({ ...elector })));
    this.electors.set(snapshot);
  }

  protected redo(): void {
    const snapshot = this.future.pop();
    if (!snapshot) return;
    this.history.push(this.electors().map((elector) => ({ ...elector })));
    this.electors.set(snapshot);
  }

  protected statusLabel(status: VoterStatus): string {
    return this.language() === 'hi' ? this.statusLabels[status].hi : this.statusLabels[status].en;
  }

  protected sectionLabel(sectionId: string): string {
    return this.sectionLabels[sectionId] ?? `Section ${sectionId}`;
  }

  protected electorInitials(name: string): string {
    const words = name.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return '—';
    const first = words[0].charAt(0);
    const surname = words.length > 1 ? words[words.length - 1].charAt(0) : '';
    return `${first}${surname}`.toUpperCase();
  }

  protected scopeLabel(): string {
    return this.activePart() === 'combined' ? 'Parts 205 & 206' : `Part ${this.activePart()}`;
  }

  protected auditFlagLabel(match: ElectorAuditMatch): string {
    if (match.ageGapValid && !match.houseNoChanged) {
      return `✓ Consistent (+${match.ageGapYears}y span)`;
    }
    const issues: string[] = [];
    if (!match.ageGapValid) {
      issues.push(`Age ${match.ageGapYears > 0 ? '+' : ''}${match.ageGapYears}y`);
    }
    if (match.houseNoChanged) issues.push('House moved');
    return `Review · ${issues.join(' · ')}`;
  }

  private normalizeEpic(value: string): string {
    return value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  }

  private normalizeHouseNo(value: string): string {
    const normalized = value.trim().toLowerCase();
    return /^(\d+)/.exec(normalized)?.[1] ?? normalized;
  }

  private normalizeName(value: string): string {
    return value.trim().toLowerCase().replace(/\s+/g, '');
  }

  protected openForm(): void {
    const activePart = this.activePart();
    this.formPart = activePart === 'combined' ? '205' : activePart;
    this.formOpen = true;
  }

  protected setFormPart(value: string): void {
    if (value === '205' || value === '206') {
      this.formPart = value;
    }
  }

  protected closeForm(): void {
    this.formOpen = false;
  }

  protected saveNewVoter(): void {
    if (!this.formVoter.nameHi.trim() || !this.formVoter.nameEn.trim()) {
      this.saveMessage = 'Hindi and English names are required.';
      return;
    }
    this.saveSnapshot();
    const partElectors = this.electors().filter((elector) => elector.partNumber === this.formPart);
    const serialNo =
      partElectors.reduce((maximum, elector) => Math.max(maximum, elector.serialNo), 0) + 1;
    const newElector: Elector = {
      id: `${this.formPart}-${Date.now()}`,
      partNumber: this.formPart,
      serialNo,
      houseNo: this.formVoter.houseNo,
      nameHi: this.formVoter.nameHi,
      nameEn: this.formVoter.nameEn,
      relativeNameHi: this.formVoter.relativeNameHi,
      relativeNameEn: this.formVoter.relativeNameEn,
      relation: this.formVoter.relation,
      gender: this.formVoter.gender,
      age: Number(this.formVoter.age),
      epicNo: this.formVoter.epicNo,
      sectionId: this.sectionFilter() === 'All' ? '1' : this.sectionFilter(),
      status: 'unverified',
      mobileNo: null,
    };
    this.electors.update((records) => [...records, newElector]);
    this.saveMessage = 'New voter saved successfully.';
    this.formVoter = {
      houseNo: '',
      nameHi: '',
      nameEn: '',
      relation: 'F',
      relativeNameHi: '',
      relativeNameEn: '',
      gender: 'M',
      age: 18,
      epicNo: '',
    };
    window.setTimeout(() => {
      this.saveMessage = '';
      this.closeForm();
    }, 700);
  }

  protected openSlip(elector: Elector): void {
    this.selectedSlip = elector;
    this.slipOpen = true;
  }

  protected closeSlip(): void {
    this.slipOpen = false;
    this.selectedSlip = null;
  }

  protected printSlip(): void {
    window.print();
  }

  protected exportCsv(): void {
    const headers = [
      'Part',
      'Serial',
      'House',
      'Name Hindi',
      'Name English',
      'Relation',
      'Relative Hindi',
      'Relative English',
      'Gender',
      'Age',
      'EPIC',
      'Status',
    ];
    const rows = this.filteredElectors().map((elector) => [
      elector.partNumber,
      elector.serialNo,
      elector.houseNo,
      elector.nameHi,
      elector.nameEn,
      elector.relation,
      elector.relativeNameHi,
      elector.relativeNameEn,
      elector.gender,
      elector.age,
      elector.epicNo,
      elector.status,
    ]);
    const csv = [headers, ...rows]
      .map((row) => row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(','))
      .join('\n');
    const blob = new Blob(['\ufeff', csv], {
      type: 'text/csv;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download =
      this.activePart() === 'combined'
        ? 'combined-electors.csv'
        : `part-${this.activePart()}-electors.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  protected resetFilters(): void {
    this.searchText.set('');
    this.sectionFilter.set('All');
    this.genderFilter.set('All');
    this.ageFilter.set('All');
    this.statusFilter.set('All');
    this.currentPage.set(1);
  }

  protected isVoted(elector: Elector): boolean {
    return elector.status === 'voted';
  }
}
