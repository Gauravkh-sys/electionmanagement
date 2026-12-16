export type VoterStatus =
  | 'unverified'
  | 'confirmed'
  | 'voted'
  | 'shifted'
  | 'deceased'
  | 'duplicate';

export type Gender = 'M' | 'F' | 'T';

export interface Elector {
  id: string;
  partNumber: '205' | '206';
  serialNo: number;

  houseNo: string;

  nameHi: string;
  nameEn: string;

  relativeNameHi: string;
  relativeNameEn: string;

  relation: string;

  gender: Gender;
  age: number;

  epicNo: string;

  sectionId: string;

  status: VoterStatus;

  mobileNo: string | null;
}