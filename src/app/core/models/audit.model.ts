import { Elector } from './elector.model';

export type AuditMatchStatus = 'matched' | 'current-only' | 'legacy-only';

export type AuditIssue =
  'age-gap' | 'house-changed' | 'relative-changed' | 'name-changed' | 'missing-epic';

export interface LegacyElectorRecord {
  id: string;

  serialNo: number;

  houseNo: string;

  nameHi: string;
  nameEn: string;

  relativeNameHi: string;
  relativeNameEn: string;

  relation: string;

  age2003: number;

  epicNo: string;
}

export interface ElectorAuditMatch {
  id: string;

  currentElector: Elector;

  legacyElector: LegacyElectorRecord;

  matchStatus: AuditMatchStatus;

  age2027: number;
  age2003: number;

  /**
   * Expected age difference between 2003 and 2027.
   * Calculated using JavaScript number arithmetic.
   */
  ageGapYears: number;

  ageGapValid: boolean;

  houseNoChanged: boolean;

  relativeNameChanged: boolean;

  nameChanged: boolean;

  issues: AuditIssue[];
}

export interface ElectorAuditResult {
  matchedRecords: ElectorAuditMatch[];

  currentOnlyRecords: Elector[];

  legacyOnlyRecords: LegacyElectorRecord[];

  totalMatched: number;

  totalCurrentOnly: number;

  totalLegacyOnly: number;

  totalIssues: number;
}

export interface AuditStatistics {
  totalMatched: number;

  ageGapIssues: number;

  houseChanges: number;

  relativeChanges: number;

  nameChanges: number;

  missingLegacyRecords: number;
}
