import type { Timestamp } from 'firebase/firestore';

export type MoodEmotion =
  | 'Very happy'
  | 'Happy'
  | 'Neutral'
  | 'Sad'
  | 'Anxious'
  | 'Irritated'
  | 'Stressed'
  | 'Tired'
  | 'Calm';

export type SleepHoursOption =
  | 'Less than 4 hours'
  | '4–5 hours'
  | '6–7 hours'
  | '7–9 hours'
  | 'More than 9 hours';

export type SleepQualityOption = 'Very good' | 'Good' | 'Average' | 'Poor' | 'Very poor';

export type StressFactorOption =
  | 'Academic pressure'
  | 'Exams or assignments'
  | 'Family responsibilities'
  | 'Personal relationships'
  | 'Career concerns'
  | 'Financial concerns'
  | 'Health concerns'
  | 'Overthinking'
  | 'No particular reason'
  | 'Other';

export type EnergyLevelOption =
  | 'Very energetic'
  | 'Energetic'
  | 'Moderate'
  | 'Low energy'
  | 'Completely exhausted';

export type MotivationLevelOption =
  | 'Highly motivated'
  | 'Motivated'
  | 'Neutral'
  | 'Slightly unmotivated'
  | 'Not motivated at all';

export type OverwhelmLevelOption =
  | 'Not at all'
  | 'Slightly'
  | 'Moderately'
  | 'Very much'
  | 'Extremely';

export type ReflectionMode = 'text' | 'audio' | 'video';

export interface DailySurveyRecord {
  uid: string;
  dateKey: string; // YYYY-MM-DD in user's local timezone
  moodEmotion: MoodEmotion;
  moodRating: number; // 1..10
  sleepHours: SleepHoursOption;
  sleepQuality: SleepQualityOption;
  stressRating: number; // 1..10
  stressFactors: StressFactorOption[];
  stressOtherNote?: string;
  energyLevel: EnergyLevelOption;
  energyScore: number; // 1..10 numeric mapping for charts
  motivationLevel: MotivationLevelOption;
  overwhelmLevel: OverwhelmLevelOption;
  reflectionMode: ReflectionMode;
  reflectionText?: string;
  mediaDurationSec?: number;
  audioDurationSec?: number;
  videoDurationSec?: number;
  followUpAnswers?: Record<string, string>;
  rootCauseSummary?: string;
  completedAt?: Timestamp;
  updatedAt?: Timestamp;
}
