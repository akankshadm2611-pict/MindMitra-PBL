import type { Timestamp } from 'firebase/firestore';
import type { GenderOption, MentalHistoryOption } from '../lib/security';

export type AuthProviderKind = 'password' | 'google' | 'google+password';

export interface UserProfile {
  uid: string;
  mindMitraId: string;
  fullName: string;
  email: string;
  phone: string;
  age: number;
  gender: GenderOption;
  photoUrl?: string;
  personalHistory?: MentalHistoryOption[];
  personalHistoryNote?: string;
  familyHistory?: MentalHistoryOption[];
  familyHistoryNote?: string;
  authProvider: AuthProviderKind;
  securityQuestion: string;
  securityAnswerSalt: string;
  securityAnswerHash: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface MemberIdLookup {
  uid: string;
  mindMitraId: string;
  email: string;
  securityQuestion: string;
  securityAnswerSalt: string;
  securityAnswerHash: string;
  createdAt?: Timestamp;
}
