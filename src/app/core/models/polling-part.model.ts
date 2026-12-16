import { Elector } from './elector.model';
import { Section } from './section.model';

export interface PollingPart {
  id: '205' | '206';

  nameHi: string;
  nameEn: string;

  addressHi: string;
  addressEn: string;

  male: number;
  female: number;
  thirdGender: number;
  total: number;

  sections: Section[];

  electors: Elector[];
}
