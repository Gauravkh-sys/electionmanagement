import { VoterStatus } from '../models/elector.model';

export const VOTER_STATUSES: {
  id: VoterStatus;
  labelHi: string;
  labelEn: string;
}[] = [
  {
    id: 'unverified',
    labelHi: 'असत्यापित',
    labelEn: 'Unverified'
  },
  {
    id: 'confirmed',
    labelHi: 'सत्यापित',
    labelEn: 'Confirmed'
  },
  {
    id: 'voted',
    labelHi: 'मतदान किया',
    labelEn: 'Voted'
  },
  {
    id: 'shifted',
    labelHi: 'स्थानांतरित',
    labelEn: 'Shifted'
  },
  {
    id: 'deceased',
    labelHi: 'मृत',
    labelEn: 'Deceased'
  },
  {
    id: 'duplicate',
    labelHi: 'डुप्लीकेट',
    labelEn: 'Duplicate'
  }
];