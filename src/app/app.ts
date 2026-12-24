import { CommonModule } from '@angular/common';
import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LEGACY_2003_ELECTORS } from './data/audit-2003.data';
import { PART_205_ELECTORS } from './data/part-205.data';
import { PART_206_ELECTORS } from './data/part-206.data';
import { ELECTION_CONFIG } from './core/constants/election.constants';
import { Elector, Gender, VoterStatus } from './core/models/elector.model';
import { ElectorAuditMatch, LegacyElectorRecord } from './core/models/audit.model';

type Language = 'bi' | 'hi' | 'en';
type SortMode = 'serial' | 'house';
type AppTab = 'roll' | 'households' | 'audit' | 'sections';
type ActivePart = 'combined' | '205' | '206';
type StatusFilter = 'all' | 'Not Voted' | 'Voted' | 'BLO Verified' | 'Absent/Shifted';

const DEFAULT_FESTIVAL_GREETING_HI =
  'प्रिय {{name}}, आपको और आपके परिवार को {{festival}} की हार्दिक शुभकामनाएँ!';
const DEFAULT_FESTIVAL_GREETING_EN =
  'Dear {{name}}, wishing you and your family a joyful {{festival}}!';
const DEFAULT_FESTIVAL_GREETING: Record<Language, string> = {
  bi: `${DEFAULT_FESTIVAL_GREETING_HI}\n${DEFAULT_FESTIVAL_GREETING_EN}`,
  hi: DEFAULT_FESTIVAL_GREETING_HI,
  en: DEFAULT_FESTIVAL_GREETING_EN,
};

const STATUS_FILTER_STATUSES: Record<Exclude<StatusFilter, 'all'>, VoterStatus[]> = {
  'Not Voted': ['unverified', 'deceased', 'duplicate'],
  Voted: ['voted'],
  'BLO Verified': ['confirmed'],
  'Absent/Shifted': ['shifted'],
};

const STATUS_FILTER_DEFAULT_STATUS: Record<Exclude<StatusFilter, 'all'>, VoterStatus> = {
  'Not Voted': 'unverified',
  Voted: 'voted',
  'BLO Verified': 'confirmed',
  'Absent/Shifted': 'shifted',
};

function getQualifyingDate(): Date {
  const [day, month, year] = ELECTION_CONFIG.qualifyingDate.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function formatDateInput(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function shiftDateByYears(date: Date, years: number): Date {
  const year = date.getFullYear() + years;
  const month = date.getMonth();
  const day = Math.min(date.getDate(), new Date(year, month + 1, 0).getDate());
  return new Date(year, month, day);
}

const QUALIFYING_DATE = getQualifyingDate();

function calculateAgeAtQualifyingDate(dateOfBirth: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateOfBirth);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const birthDate = new Date(year, month - 1, day);
  if (
    birthDate.getFullYear() !== year ||
    birthDate.getMonth() !== month - 1 ||
    birthDate.getDate() !== day
  ) {
    return null;
  }

  let age = QUALIFYING_DATE.getFullYear() - year;
  if (
    QUALIFYING_DATE.getMonth() < month - 1 ||
    (QUALIFYING_DATE.getMonth() === month - 1 && QUALIFYING_DATE.getDate() < day)
  ) {
    age -= 1;
  }
  return age;
}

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
  protected readonly language = signal<Language>('bi');
  protected readonly activePart = signal<ActivePart>('combined');
  protected readonly activeTab = signal<AppTab>('roll');
  protected readonly searchText = signal('');
  protected readonly houseSearchText = signal('');
  protected readonly sectionFilter = signal('All');
  protected readonly genderFilter = signal('All');
  protected readonly ageFilter = signal('All');
  protected readonly statusFilter = signal<StatusFilter>('all');
  protected readonly sortMode = signal<SortMode>('serial');
  protected readonly currentPage = signal(1);
  protected readonly pageSize = 20;
  protected readonly qualifyingDateLabel = ELECTION_CONFIG.qualifyingDate;
  protected readonly qualifyingDateInput = formatDateInput(QUALIFYING_DATE);
  protected readonly earliestBirthDate = formatDateInput(shiftDateByYears(QUALIFYING_DATE, -120));

  protected readonly electors = signal<Elector[]>(
    [...PART_205_ELECTORS, ...PART_206_ELECTORS].map((elector) => ({ ...elector })),
  );

  protected history: Elector[][] = [];
  protected future: Elector[][] = [];

  protected readonly legacyRecords: LegacyElectorRecord[] = LEGACY_2003_ELECTORS;
  protected readonly statusFilterOptions: Exclude<StatusFilter, 'all'>[] = [
    'Not Voted',
    'Voted',
    'BLO Verified',
    'Absent/Shifted',
  ];

  protected readonly sectionLabels: Record<string, string> = {
    '1': '1–हरदी|1–Hardi',
    '2': '2–अमौली|2–Amauli',
    '3': '3–हरदी धर्मदादी टोला|3–Hardi Dharmdadi Tola',
    '4': '4–हरदी बेलवातर टोला|4–Hardi Belwatar Tola',
  };

  protected readonly partElectors = computed(() => {
    const activePart = this.activePart();
    return activePart === 'combined'
      ? this.electors()
      : this.electors().filter((elector) => elector.partNumber === activePart);
  });

  protected readonly combinedElectorCount = computed(() => this.electors().length);
  protected readonly part205ElectorCount = computed(
    () => this.electors().filter((elector) => elector.partNumber === '205').length,
  );
  protected readonly part206ElectorCount = computed(
    () => this.electors().filter((elector) => elector.partNumber === '206').length,
  );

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
    const houseQuery = this.houseSearchText().trim().toLowerCase();
    let result = this.partElectors().filter((elector) => {
      const matchesQuery =
        !query ||
        elector.nameHi.toLowerCase().includes(query) ||
        elector.nameEn.toLowerCase().includes(query) ||
        elector.epicNo.toLowerCase().includes(query) ||
        elector.houseNo.toLowerCase().includes(query);
      const matchesHouse = !houseQuery || elector.houseNo.toLowerCase().includes(houseQuery);
      const matchesSection =
        this.sectionFilter() === 'All' || elector.sectionId === this.sectionFilter();
      const matchesGender = this.genderFilter() === 'All' || elector.gender === this.genderFilter();
      const selectedStatus = this.statusFilter();
      const matchesStatus =
        selectedStatus === 'all' || STATUS_FILTER_STATUSES[selectedStatus].includes(elector.status);
      let matchesAge = true;
      if (this.ageFilter() === '18-29') matchesAge = elector.age >= 18 && elector.age <= 29;
      if (this.ageFilter() === '30-49') matchesAge = elector.age >= 30 && elector.age <= 49;
      if (this.ageFilter() === '50-69') matchesAge = elector.age >= 50 && elector.age <= 69;
      if (this.ageFilter() === '70+') matchesAge = elector.age >= 70;
      return (
        matchesQuery &&
        matchesHouse &&
        matchesSection &&
        matchesGender &&
        matchesStatus &&
        matchesAge
      );
    });

    result = [...result].sort((a, b) => {
      if (houseQuery) {
        const aIsExactHouse = a.houseNo.trim().toLowerCase() === houseQuery;
        const bIsExactHouse = b.houseNo.trim().toLowerCase() === houseQuery;
        if (aIsExactHouse !== bIsExactHouse) return aIsExactHouse ? -1 : 1;
        return (
          a.houseNo.localeCompare(b.houseNo, undefined, { numeric: true }) ||
          b.age - a.age ||
          a.serialNo - b.serialNo
        );
      }
      return this.sortMode() === 'house'
        ? a.houseNo.localeCompare(b.houseNo, undefined, { numeric: true }) ||
            a.serialNo - b.serialNo
        : a.serialNo - b.serialNo;
    });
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
          a.partNumber.localeCompare(b.partNumber) || Number(a.sectionId) - Number(b.sectionId),
      );
  });

  protected readonly ageCohorts = computed(() => {
    const electors = this.partElectors();
    const cohorts = [
      {
        id: 'young',
        labelHi: '18–25 वर्ष (युवा / पहली बार मतदान करने वाले)',
        labelEn: '18–25 Years (Young / First-Time Voters)',
        color: '#0ea5e9',
        includes: (age: number) => age >= 18 && age <= 25,
      },
      {
        id: 'working',
        labelHi: '26–40 वर्ष (युवा और कार्यशील आयु वर्ग)',
        labelEn: '26–40 Years (Youth & Working Cohort)',
        color: '#5145e5',
        includes: (age: number) => age >= 26 && age <= 40,
      },
      {
        id: 'middle',
        labelHi: '41–59 वर्ष (मध्यम आयु वर्ग)',
        labelEn: '41–59 Years (Middle-Age Cohort)',
        color: '#f59e0b',
        includes: (age: number) => age >= 41 && age <= 59,
      },
      {
        id: 'senior',
        labelHi: '60+ वर्ष (वरिष्ठ नागरिक)',
        labelEn: '60+ Years (Senior Citizens)',
        color: '#059669',
        includes: (age: number) => age >= 60,
      },
    ];

    return cohorts.map(({ includes, ...cohort }) => {
      const count = electors.filter((elector) => includes(elector.age)).length;
      return {
        id: cohort.id,
        label: this.text(cohort.labelHi, cohort.labelEn),
        color: cohort.color,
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
  protected festivalMessage = DEFAULT_FESTIVAL_GREETING.bi;
  protected festivalCopyStatus = '';
  protected greetingFestival = '';
  protected greetingMessage = '';
  protected greetingOptIn = false;
  protected greetingConsentSaved = false;
  protected greetingStatus = '';
  protected savedGreetingConsents: Record<string, WhatsAppConsent> = {};
  protected formPart: Elector['partNumber'] = '205';
  private readonly greetingConsentStorageKey = 'polling-station.whatsapp-consents.v1';
  private dialogOpener: HTMLElement | null = null;

  protected formVoter = {
    houseNo: '',
    nameHi: '',
    nameEn: '',
    relation: 'F',
    relativeNameHi: '',
    relativeNameEn: '',
    gender: 'M' as Gender,
    dateOfBirth: '',
    epicNo: '',
  };

  protected selectPart(partNumber: ActivePart): void {
    this.activePart.set(partNumber);
    this.sectionFilter.set('All');
    this.currentPage.set(1);
  }

  protected setLanguage(language: Language): void {
    if (this.language() === language) return;
    const festivalMessageIsDefault = Object.values(DEFAULT_FESTIVAL_GREETING).includes(
      this.festivalMessage,
    );
    const greetingMessageIsDefault = Object.values(DEFAULT_FESTIVAL_GREETING).includes(
      this.greetingMessage,
    );
    this.language.set(language);
    if (festivalMessageIsDefault) this.festivalMessage = DEFAULT_FESTIVAL_GREETING[language];
    if (greetingMessageIsDefault) this.greetingMessage = DEFAULT_FESTIVAL_GREETING[language];
    document.documentElement.lang = language === 'en' ? 'en' : 'hi';
    document.title = this.text('मतदान केन्द्र जानकारी', 'Polling Station Information');
  }

  protected text(hindi: string, english: string): string {
    if (this.language() === 'hi') return hindi || english;
    if (this.language() === 'en') return english || hindi;
    if (!hindi) return english;
    if (!english || hindi === english) return hindi;
    return `${hindi} / ${english}`;
  }

  protected setTab(tab: AppTab): void {
    this.activeTab.set(tab);
  }

  protected handleDialogKeydown(
    event: KeyboardEvent,
    dialog: 'form' | 'slip' | 'festival' | 'greeting',
  ): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      if (dialog === 'form') this.closeForm();
      if (dialog === 'slip') this.closeSlip();
      if (dialog === 'festival') this.closeFestivalDraft();
      if (dialog === 'greeting') this.closeHouseholdGreeting();
      return;
    }

    if (event.key !== 'Tab' || !(event.currentTarget instanceof HTMLElement)) return;
    const dialogElement = event.currentTarget;
    const focusableElements = [
      ...dialogElement.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ),
    ].filter((element) => element.getClientRects().length > 0);
    if (focusableElements.length === 0) {
      event.preventDefault();
      dialogElement.focus();
      return;
    }

    const first = focusableElements[0];
    const last = focusableElements[focusableElements.length - 1];
    const activeElement = document.activeElement;
    const activeElementIsFocusable =
      activeElement instanceof HTMLElement && focusableElements.includes(activeElement);
    if (event.shiftKey && (activeElement === first || !activeElementIsFocusable)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (activeElement === last || !activeElementIsFocusable)) {
      event.preventDefault();
      first.focus();
    }
  }

  private captureDialogOpener(): void {
    this.dialogOpener =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
  }

  private focusDialog(): void {
    window.setTimeout(() => {
      document
        .querySelector<HTMLElement>('.dialog-backdrop [role="dialog"] button:not([disabled])')
        ?.focus();
    });
  }

  private restoreDialogOpener(): void {
    const opener = this.dialogOpener;
    this.dialogOpener = null;
    window.setTimeout(() => opener?.focus());
  }

  protected openFestivalDraft(): void {
    this.captureDialogOpener();
    this.festivalCopyStatus = '';
    this.festivalDraftOpen = true;
    this.focusDialog();
  }

  protected closeFestivalDraft(): void {
    this.festivalDraftOpen = false;
    this.restoreDialogOpener();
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
    this.captureDialogOpener();
    this.greetingStatus = '';
    this.savedGreetingConsents = this.readSavedGreetingConsents();
    this.greetingElector = elector;
    this.greetingFestival = this.festivalName;
    this.greetingMessage = this.festivalMessage;

    const phone = this.normalizeWhatsAppPhone(elector.mobileNo);
    const consent = this.savedGreetingConsents[elector.id];
    this.greetingConsentSaved = Boolean(phone && consent?.phone === phone);
    this.greetingOptIn = this.greetingConsentSaved;
    this.focusDialog();
  }

  protected closeHouseholdGreeting(): void {
    this.greetingElector = null;
    this.greetingStatus = '';
    this.restoreDialogOpener();
  }

  protected householdGreetingPreview(): string {
    return this.greetingMessage
      .replace(
        /\{\{name\}\}/g,
        this.greetingElector
          ? this.text(this.greetingElector.nameHi, this.greetingElector.nameEn)
          : '[name]',
      )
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
      this.greetingStatus = this.text(
        'इस मतदाता के लिए मान्य मोबाइल नंबर उपलब्ध नहीं है।',
        'A valid mobile number is not available for this elector.',
      );
      return;
    }
    if (!this.greetingOptIn) {
      this.greetingStatus = this.text(
        'WhatsApp खोलने से पहले पुष्टि करें कि मतदाता ने सहमति दी है।',
        'Confirm the elector opted in before opening WhatsApp.',
      );
      return;
    }
    if (!this.greetingFestival.trim() || !this.greetingMessage.trim()) {
      this.greetingStatus = this.text(
        'पहले त्योहार और शुभकामना संदेश दर्ज करें।',
        'Enter a festival and greeting message first.',
      );
      return;
    }

    const existingConsent = this.savedGreetingConsents[elector.id];
    const consent =
      existingConsent?.phone === phone
        ? existingConsent
        : { phone, consentedAt: new Date().toISOString() };
    const updatedConsents = { ...this.savedGreetingConsents, [elector.id]: consent };
    try {
      window.localStorage.setItem(this.greetingConsentStorageKey, JSON.stringify(updatedConsents));
    } catch (error) {
      console.error('Unable to save WhatsApp consent in local storage.', error);
      this.greetingStatus = this.text(
        'इस ब्राउज़र में सहमति सहेजी नहीं जा सकी; WhatsApp नहीं खोला गया।',
        'Consent could not be saved in this browser; WhatsApp was not opened.',
      );
      return;
    }

    this.savedGreetingConsents = updatedConsents;
    this.greetingConsentSaved = true;
    const url = `https://wa.me/${phone}?text=${encodeURIComponent(this.householdGreetingPreview())}`;
    const whatsappWindow = window.open(url, '_blank');
    if (!whatsappWindow) {
      this.greetingStatus = this.text(
        'सहमति सहेजी गई, लेकिन ब्राउज़र ने WhatsApp को रोका। पॉप-अप की अनुमति देकर फिर कोशिश करें।',
        'Consent was saved, but the browser blocked WhatsApp. Allow pop-ups and try again.',
      );
      return;
    }

    whatsappWindow.opener = null;
    this.greetingStatus = this.text(
      'WhatsApp खुल गया है। संदेश देखें और वहीं भेजें।',
      'WhatsApp opened. Review the greeting and press Send there.',
    );
  }

  protected revokeWhatsAppConsent(): void {
    const elector = this.greetingElector;
    if (!elector) return;

    const updatedConsents = { ...this.savedGreetingConsents };
    delete updatedConsents[elector.id];
    try {
      window.localStorage.setItem(this.greetingConsentStorageKey, JSON.stringify(updatedConsents));
    } catch (error) {
      console.error('Unable to revoke WhatsApp consent from local storage.', error);
      this.greetingStatus = this.text(
        'इस ब्राउज़र से सहमति हटाई नहीं जा सकी।',
        'Consent could not be removed from this browser.',
      );
      return;
    }

    this.savedGreetingConsents = updatedConsents;
    this.greetingConsentSaved = false;
    this.greetingOptIn = false;
    this.greetingStatus = this.text(
      'सहेजी गई WhatsApp सहमति इस ब्राउज़र से हटा दी गई।',
      'Saved WhatsApp consent was removed from this browser.',
    );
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
      this.greetingStatus = this.text(
        'सहेजी गई सहमति पढ़ी नहीं जा सकी; WhatsApp खोलने से पहले फिर से सहमति की पुष्टि करें।',
        'Saved consent could not be read; confirm opt-in again before opening WhatsApp.',
      );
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
      this.festivalCopyStatus = this.text(
        'क्लिपबोर्ड उपलब्ध नहीं है। पूर्वावलोकन चुनकर स्वयं कॉपी करें।',
        'Clipboard access is unavailable. Select and copy the preview manually.',
      );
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
      this.festivalCopyStatus = this.text(
        'ड्राफ़्ट क्लिपबोर्ड पर कॉपी हुआ।',
        'Draft copied to clipboard.',
      );
    } catch (error) {
      console.error('Unable to copy festival greeting draft.', error);
      this.festivalCopyStatus = this.text(
        'ड्राफ़्ट कॉपी नहीं हो सका। पूर्वावलोकन चुनकर स्वयं कॉपी करें।',
        'Could not copy the draft. Select and copy the preview manually.',
      );
    } finally {
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
    }
  }

  protected setSearch(value: string): void {
    this.searchText.set(value);
    this.currentPage.set(1);
  }

  protected setHouseSearch(value: string): void {
    this.houseSearchText.set(value);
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

  protected setStatus(value: StatusFilter): void {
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

  protected changePollStatus(elector: Elector, status: Exclude<StatusFilter, 'all'>): void {
    this.changeStatus(elector, STATUS_FILTER_DEFAULT_STATUS[status]);
  }

  protected pollStatusCategory(status: VoterStatus): Exclude<StatusFilter, 'all'> {
    if (status === 'voted') return 'Voted';
    if (status === 'confirmed') return 'BLO Verified';
    if (status === 'shifted') return 'Absent/Shifted';
    return 'Not Voted';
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
        return this.text('मतदान किया', 'Voted');
      case 'confirmed':
        return this.text('बीएलओ द्वारा सत्यापित', 'BLO Verified');
      case 'shifted':
        return this.text('अनुपस्थित/स्थानांतरित', 'Absent/Shifted');
      case 'deceased':
        return this.text('दिवंगत', 'Deceased');
      case 'duplicate':
        return this.text('डुप्लिकेट', 'Duplicate');
      default:
        return this.text('मतदान नहीं किया', 'Not Voted');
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

  protected sectionLabel(sectionId: string): string {
    const labels = this.sectionLabels[sectionId] ?? `${sectionId}–अनुभाग|Section ${sectionId}`;
    const [hindi, english] = labels.split('|');
    return this.text(hindi, english);
  }

  protected genderLabel(gender: Gender): string {
    switch (gender) {
      case 'M':
        return this.text('पुरुष', 'Male');
      case 'F':
        return this.text('महिला', 'Female');
      default:
        return this.text('तृतीय लिंग', 'Third Gender');
    }
  }

  protected relationLabel(relation: string): string {
    switch (relation) {
      case 'F':
        return this.text('पिता', 'Father');
      case 'H':
        return this.text('पति', 'Husband');
      case 'M':
        return this.text('माता', 'Mother');
      default:
        return this.text('अन्य', 'Other');
    }
  }

  protected statusFilterLabel(status: Exclude<StatusFilter, 'all'>): string {
    switch (status) {
      case 'Not Voted':
        return this.text('मतदान नहीं किया', 'Not Voted');
      case 'Voted':
        return this.text('मतदान किया', 'Voted');
      case 'BLO Verified':
        return this.text('बीएलओ द्वारा सत्यापित', 'BLO Verified');
      case 'Absent/Shifted':
        return this.text('अनुपस्थित/स्थानांतरित', 'Absent/Shifted');
    }
  }

  protected electorInitials(name: string): string {
    const words = name.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return '—';
    const first = words[0].charAt(0);
    const surname = words.length > 1 ? words[words.length - 1].charAt(0) : '';
    return `${first}${surname}`.toUpperCase();
  }

  protected scopeLabel(): string {
    return this.activePart() === 'combined'
      ? this.text('भाग 205 और 206', 'Parts 205 & 206')
      : this.text(`भाग ${this.activePart()}`, `Part ${this.activePart()}`);
  }

  protected auditFlagLabel(match: ElectorAuditMatch): string {
    if (match.ageGapValid && !match.houseNoChanged) {
      return this.text(
        `✓ संगत (+${match.ageGapYears} वर्ष का अंतर)`,
        `✓ Consistent (+${match.ageGapYears}y span)`,
      );
    }
    const issues: string[] = [];
    if (!match.ageGapValid) {
      issues.push(
        this.text('आयु', 'Age') +
          ` ${match.ageGapYears > 0 ? '+' : ''}${match.ageGapYears}${this.text(' वर्ष', 'y')}`,
      );
    }
    if (match.houseNoChanged) issues.push(this.text('मकान बदला', 'House moved'));
    return `${this.text('समीक्षा', 'Review')} · ${issues.join(' · ')}`;
  }

  private normalizeEpic(value: string): string {
    return value
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');
  }

  private normalizeHouseNo(value: string): string {
    const normalized = value.trim().toLowerCase();
    return /^(\d+)/.exec(normalized)?.[1] ?? normalized;
  }

  private normalizeName(value: string): string {
    return value.trim().toLowerCase().replace(/\s+/g, '');
  }

  protected openForm(): void {
    this.captureDialogOpener();
    const activePart = this.activePart();
    this.formPart = activePart === 'combined' ? '205' : activePart;
    this.formOpen = true;
    this.focusDialog();
  }

  protected setFormPart(value: string): void {
    if (value === '205' || value === '206') {
      this.formPart = value;
    }
  }

  protected closeForm(): void {
    this.formOpen = false;
    this.restoreDialogOpener();
  }

  protected ageAtQualifyingDate(): number | null {
    return calculateAgeAtQualifyingDate(this.formVoter.dateOfBirth);
  }

  protected isFormAgeEligible(): boolean {
    const age = this.ageAtQualifyingDate();
    return age !== null && age >= 18 && age <= 120;
  }

  protected formAgeMessage(): string {
    if (!this.formVoter.dateOfBirth) {
      return this.text(
        `अर्हता तिथि ${this.qualifyingDateLabel} तक आयु 18 वर्ष या अधिक होनी चाहिए।`,
        `Must be at least 18 on the qualifying date (${this.qualifyingDateLabel}).`,
      );
    }

    const age = this.ageAtQualifyingDate();
    if (age === null) {
      return this.text('जन्म तिथि मान्य नहीं है।', 'Enter a valid date of birth.');
    }
    if (age < 18) {
      return this.text(
        `अर्हता तिथि तक आयु ${age} वर्ष होगी; कम से कम 18 वर्ष आवश्यक हैं।`,
        `Age will be ${age} on the qualifying date; at least 18 is required.`,
      );
    }
    if (age > 120) {
      return this.text('अधिकतम आयु 120 वर्ष है।', 'Maximum age is 120 years.');
    }
    return this.text(
      `अर्हता तिथि पर आयु ${age} वर्ष।`,
      `Age on qualifying date: ${age}.`,
    );
  }

  protected saveNewVoter(): void {
    if (!this.formVoter.nameHi.trim() || !this.formVoter.nameEn.trim()) {
      this.saveMessage = this.text(
        'हिंदी और अंग्रेज़ी नाम आवश्यक हैं।',
        'Hindi and English names are required.',
      );
      return;
    }
    if (!this.formVoter.dateOfBirth) {
      this.saveMessage = this.text('जन्म तिथि आवश्यक है।', 'Date of birth is required.');
      return;
    }
    const age = this.ageAtQualifyingDate();
    if (age === null) {
      this.saveMessage = this.text('जन्म तिथि मान्य नहीं है।', 'Enter a valid date of birth.');
      return;
    }
    if (age < 18) {
      this.saveMessage = this.text(
        `अर्हता तिथि ${this.qualifyingDateLabel} तक आयु कम से कम 18 वर्ष होनी चाहिए।`,
        `Voter must be at least 18 on the qualifying date (${this.qualifyingDateLabel}).`,
      );
      return;
    }
    if (age > 120) {
      this.saveMessage = this.text('अधिकतम आयु 120 वर्ष है।', 'Maximum age is 120 years.');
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
      age,
      epicNo: this.formVoter.epicNo,
      sectionId: this.sectionFilter() === 'All' ? '1' : this.sectionFilter(),
      status: 'unverified',
      mobileNo: null,
    };
    this.electors.update((records) => [...records, newElector]);
    this.saveMessage = this.text('नया मतदाता सफलतापूर्वक सहेजा गया।', 'New voter saved successfully.');
    this.formVoter = {
      houseNo: '',
      nameHi: '',
      nameEn: '',
      relation: 'F',
      relativeNameHi: '',
      relativeNameEn: '',
      gender: 'M',
      dateOfBirth: '',
      epicNo: '',
    };
    window.setTimeout(() => {
      this.saveMessage = '';
      this.closeForm();
    }, 700);
  }

  protected openSlip(elector: Elector): void {
    this.captureDialogOpener();
    this.selectedSlip = elector;
    this.slipOpen = true;
    this.focusDialog();
  }

  protected closeSlip(): void {
    this.slipOpen = false;
    this.selectedSlip = null;
    this.restoreDialogOpener();
  }

  protected printSlip(): void {
    window.print();
  }

  protected exportCsv(): void {
    const headers = [
      this.text('भाग', 'Part'),
      this.text('क्रम संख्या', 'Serial'),
      this.text('मकान', 'House'),
      this.text('नाम हिंदी', 'Name Hindi'),
      this.text('नाम अंग्रेज़ी', 'Name English'),
      this.text('संबंध', 'Relation'),
      this.text('संबंधी हिंदी', 'Relative Hindi'),
      this.text('संबंधी अंग्रेज़ी', 'Relative English'),
      this.text('लिंग', 'Gender'),
      this.text('आयु', 'Age'),
      'EPIC',
      this.text('स्थिति', 'Status'),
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
    this.houseSearchText.set('');
    this.sectionFilter.set('All');
    this.genderFilter.set('All');
    this.ageFilter.set('All');
    this.statusFilter.set('all');
    this.currentPage.set(1);
  }

  protected isVoted(elector: Elector): boolean {
    return elector.status === 'voted';
  }
}
