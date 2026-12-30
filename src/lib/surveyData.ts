import type {
  DailySurveyRecord,
  EnergyLevelOption,
  MoodEmotion,
  MotivationLevelOption,
  OverwhelmLevelOption,
  SleepHoursOption,
  SleepQualityOption,
  StressFactorOption,
} from '../types/survey';
import type { MentalHistoryOption } from './security';
import type { UserProfile } from '../types/user';

export const MOOD_OPTIONS: { value: MoodEmotion; emoji: string; label: string }[] = [
  { value: 'Very happy', emoji: '😄', label: 'Very happy' },
  { value: 'Happy', emoji: '🙂', label: 'Happy' },
  { value: 'Neutral', emoji: '😐', label: 'Neutral' },
  { value: 'Sad', emoji: '😔', label: 'Sad' },
  { value: 'Anxious', emoji: '😰', label: 'Anxious' },
  { value: 'Irritated', emoji: '😠', label: 'Irritated' },
  { value: 'Stressed', emoji: '😩', label: 'Stressed' },
  { value: 'Tired', emoji: '😴', label: 'Tired' },
  { value: 'Calm', emoji: '😌', label: 'Calm' },
];

export const SLEEP_HOURS_OPTIONS: SleepHoursOption[] = [
  'Less than 4 hours',
  '4–5 hours',
  '6–7 hours',
  '7–9 hours',
  'More than 9 hours',
];

export const SLEEP_QUALITY_OPTIONS: SleepQualityOption[] = [
  'Very good',
  'Good',
  'Average',
  'Poor',
  'Very poor',
];

export const STRESS_FACTOR_OPTIONS: StressFactorOption[] = [
  'Academic pressure',
  'Exams or assignments',
  'Family responsibilities',
  'Personal relationships',
  'Career concerns',
  'Financial concerns',
  'Health concerns',
  'Overthinking',
  'No particular reason',
  'Other',
];

export const ENERGY_OPTIONS: { value: EnergyLevelOption; score: number; short: string }[] = [
  { value: 'Very energetic', score: 10, short: 'Very High' },
  { value: 'Energetic', score: 8, short: 'High' },
  { value: 'Moderate', score: 6, short: 'Moderate' },
  { value: 'Low energy', score: 4, short: 'Low' },
  { value: 'Completely exhausted', score: 2, short: 'Exhausted' },
];

export const MOTIVATION_OPTIONS: MotivationLevelOption[] = [
  'Highly motivated',
  'Motivated',
  'Neutral',
  'Slightly unmotivated',
  'Not motivated at all',
];

export const OVERWHELM_OPTIONS: OverwhelmLevelOption[] = [
  'Not at all',
  'Slightly',
  'Moderately',
  'Very much',
  'Extremely',
];

export interface FollowUpQuestion {
  id: string;
  prompt: string;
  kind: 'text' | 'yesno' | 'chips';
  chips?: string[];
  placeholder?: string;
}

export function getFollowUpQuestions(emotion: MoodEmotion): {
  title: string;
  subtitle: string;
  questions: FollowUpQuestion[];
} {
  switch (emotion) {
    case 'Very happy':
    case 'Happy':
    case 'Calm':
      return {
        title: "Let's capture this good energy",
        subtitle: 'A few quick questions to reflect on what is lifting your mood today.',
        questions: [
          {
            id: 'happy_reason',
            prompt: 'What is making you feel happy today?',
            kind: 'text',
            placeholder: 'Share what brought a smile to your day...',
          },
          {
            id: 'happy_positive_event',
            prompt: 'Did something positive happen recently?',
            kind: 'text',
            placeholder: 'A moment, win, or kind conversation...',
          },
          {
            id: 'happy_looking_forward',
            prompt: 'What are you looking forward to today?',
            kind: 'text',
            placeholder: 'Something you are excited about...',
          },
          {
            id: 'happy_save_journal',
            prompt: 'Would you like to save this positive moment in your journal?',
            kind: 'yesno',
          },
        ],
      };

    case 'Sad':
      return {
        title: "We're here with you",
        subtitle: 'Take your time—understanding what lies beneath can bring gentle relief.',
        questions: [
          {
            id: 'sad_root_reason',
            prompt: 'What feels like the main reason behind feeling sad right now?',
            kind: 'chips',
            chips: [
              'Studies / work pressure',
              'Feeling lonely',
              'Personal relationships',
              'Family matter',
              'Missing someone',
              'Burnout / exhaustion',
              'Not sure yet',
            ],
          },
          {
            id: 'sad_affecting',
            prompt: 'Is there something that has been affecting your mood?',
            kind: 'text',
            placeholder: 'Write as much or as little as feels comfortable...',
          },
          {
            id: 'sad_duration',
            prompt: 'Have you been feeling this way for a while?',
            kind: 'chips',
            chips: ['Just today', 'A few days', 'Over a week', 'On and off lately'],
          },
          {
            id: 'sad_bothering',
            prompt: 'Would you like to share what is bothering you?',
            kind: 'text',
            placeholder: 'This space is private and yours...',
          },
          {
            id: 'sad_helps',
            prompt: 'What usually helps you feel better?',
            kind: 'text',
            placeholder: 'Music, talking to a friend, a quiet walk...',
          },
        ],
      };

    case 'Stressed':
      return {
        title: "Let's unpack what feels heavy",
        subtitle: 'Identifying the core source of stress helps take one manageable step.',
        questions: [
          {
            id: 'stressed_cause',
            prompt: 'What is causing you the most stress right now?',
            kind: 'text',
            placeholder: 'The biggest thing weighing on your mind...',
          },
          {
            id: 'stressed_area',
            prompt: 'Is it related to studies, work or personal life?',
            kind: 'chips',
            chips: ['Studies', 'Work', 'Personal life', 'A mix of these'],
          },
          {
            id: 'stressed_overwhelmed',
            prompt: 'Do you feel overwhelmed by your responsibilities?',
            kind: 'yesno',
          },
          {
            id: 'stressed_break',
            prompt: 'Would you like to take a short relaxation break?',
            kind: 'yesno',
          },
        ],
      };

    case 'Anxious':
      return {
        title: "Let's steady your thoughts",
        subtitle: 'Naming worries often helps them feel smaller and easier to hold.',
        questions: [
          {
            id: 'anxious_worried',
            prompt: 'Is there something specific you are worried about?',
            kind: 'text',
            placeholder: 'What has been circling your mind...',
          },
          {
            id: 'anxious_event',
            prompt: 'Are you feeling nervous about an upcoming event?',
            kind: 'text',
            placeholder: 'An exam, meeting, conversation, or deadline...',
          },
          {
            id: 'anxious_relax',
            prompt: 'Are you finding it difficult to relax?',
            kind: 'yesno',
          },
          {
            id: 'anxious_breathing',
            prompt: 'Would you like to try a guided breathing exercise?',
            kind: 'yesno',
          },
        ],
      };

    case 'Tired':
      return {
        title: 'Checking in on your energy',
        subtitle: 'Listening to fatigue early protects both your mind and body.',
        questions: [
          {
            id: 'tired_rest',
            prompt: 'Did you get enough rest last night?',
            kind: 'yesno',
          },
          {
            id: 'tired_continuous',
            prompt: 'Have you been working or studying continuously?',
            kind: 'yesno',
          },
          {
            id: 'tired_type',
            prompt: 'Are you feeling physically tired or mentally exhausted?',
            kind: 'chips',
            chips: ['Physically tired', 'Mentally exhausted', 'Both'],
          },
          {
            id: 'tired_break',
            prompt: 'Would a short break help you right now?',
            kind: 'yesno',
          },
        ],
      };

    case 'Irritated':
      return {
        title: 'A moment to cool down',
        subtitle: 'It is completely okay to feel frustrated—let us look at what triggered it.',
        questions: [
          {
            id: 'irritated_event',
            prompt: 'Did something happen that made you feel this way?',
            kind: 'text',
            placeholder: 'What sparked the frustration...',
          },
          {
            id: 'irritated_situation',
            prompt: 'Are you feeling frustrated with a particular situation?',
            kind: 'text',
            placeholder: 'Feel free to name the situation...',
          },
          {
            id: 'irritated_choice',
            prompt: 'Would you like to talk about it or take a moment to relax?',
            kind: 'chips',
            chips: ['Talk about it', 'Take a moment to relax', 'Both'],
          },
        ],
      };

    case 'Neutral':
    default:
      return {
        title: 'Checking in calmly',
        subtitle: 'Even steady, neutral days are helpful to notice.',
        questions: [
          {
            id: 'neutral_start',
            prompt: 'How has your day started so far?',
            kind: 'text',
            placeholder: 'A sentence or two about how today feels...',
          },
        ],
      };
  }
}

export function getGreetingForHour(date = new Date()): string {
  const hour = date.getHours();
  if (hour < 12) return 'Good morning!';
  if (hour < 17) return 'Good afternoon!';
  return 'Good evening!';
}

export function getLocalDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function sleepHoursToDisplay(option?: SleepHoursOption): string {
  switch (option) {
    case 'Less than 4 hours':
      return '< 4 hrs';
    case '4–5 hours':
      return '4.5 hrs';
    case '6–7 hours':
      return '6.5 hrs';
    case '7–9 hours':
      return '8 hrs';
    case 'More than 9 hours':
      return '9.5 hrs';
    default:
      return '—';
  }
}

export function energyToScore(option: EnergyLevelOption): number {
  return ENERGY_OPTIONS.find((item) => item.value === option)?.score ?? 6;
}

export function energyToShortLabel(option?: EnergyLevelOption): string {
  if (!option) return '—';
  return ENERGY_OPTIONS.find((item) => item.value === option)?.short ?? option;
}

export function calculateStreak(completedDateKeys: Set<string>, today = new Date()): number {
  let streak = 0;
  const cursor = new Date(today.getFullYear(), today.getMonth(), today.getDate());

  // If today is completed, count starting today; otherwise allow yesterday's streak to remain visible
  if (!completedDateKeys.has(getLocalDateKey(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
  }

  while (completedDateKeys.has(getLocalDateKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  return streak;
}

export function formatDateKeyLong(dateKey: string): string {
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateKey;
  const date = new Date(parts[0], parts[1] - 1, parts[2]);
  return date.toLocaleDateString(undefined, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

function getActiveConditions(list?: MentalHistoryOption[]): MentalHistoryOption[] {
  if (!list || list.length === 0) return [];
  return list.filter((item) => item !== 'None' && item !== 'Prefer not to say');
}

export interface WellnessHistoryAnalysis {
  summary: string;
  historyContextNote: string | null;
  signals: string[];
  careSuggestion: string;
  hasPersonalOrFamilyHistory: boolean;
}

export function analyzeSurveyWithHistory(
  survey: DailySurveyRecord,
  profile?: Pick<UserProfile, 'personalHistory' | 'familyHistory'> | null,
): WellnessHistoryAnalysis {
  const personal = getActiveConditions(profile?.personalHistory);
  const family = getActiveConditions(profile?.familyHistory);
  const hasHistory = personal.length > 0 || family.length > 0;
  const signals: string[] = [];

  const poorSleep =
    survey.sleepQuality === 'Poor' ||
    survey.sleepQuality === 'Very poor' ||
    survey.sleepHours === 'Less than 4 hours' ||
    survey.sleepHours === '4–5 hours';
  const highStress = survey.stressRating >= 7;
  const moderateStress = survey.stressRating >= 5;
  const highOverwhelm =
    survey.overwhelmLevel === 'Very much' || survey.overwhelmLevel === 'Extremely';
  const lowMood =
    survey.moodRating <= 4 ||
    survey.moodEmotion === 'Sad' ||
    survey.moodEmotion === 'Anxious' ||
    survey.moodEmotion === 'Stressed';
  const lowEnergy =
    survey.energyLevel === 'Low energy' || survey.energyLevel === 'Completely exhausted';

  if (highStress) {
    signals.push(`Elevated stress level (${survey.stressRating}/10)`);
  }
  if (poorSleep) {
    signals.push(`Rest was light (${survey.sleepHours}, ${survey.sleepQuality.toLowerCase()} quality)`);
  }
  if (highOverwhelm) {
    signals.push(`Mental overwhelm reported as "${survey.overwhelmLevel}"`);
  }
  if (lowEnergy) {
    signals.push(`Energy is low (${survey.energyLevel.toLowerCase()})`);
  }
  if (survey.moodRating >= 7 && survey.stressRating <= 4) {
    signals.push('Balanced mood and steady stress');
  }

  // History-aware supportive pattern checks (explicitly non-diagnostic)
  const historyNotes: string[] = [];

  if (personal.includes('Anxiety') && (survey.moodEmotion === 'Anxious' || moderateStress)) {
    historyNotes.push(
      'Because you noted a past history of anxiety, elevated stress or worry today deserves extra gentle pacing and grounding.',
    );
  }
  if (personal.includes('Depression') && (survey.moodRating <= 4 || survey.moodEmotion === 'Sad' || lowEnergy)) {
    historyNotes.push(
      'With your personal history of depression, noticing lower mood or energy early is a meaningful form of self-care—consider reaching out to someone you trust today.',
    );
  }
  if (personal.includes('Burnout / Chronic Stress') && (highStress || lowEnergy || highOverwhelm)) {
    historyNotes.push(
      'Given your background with burnout or chronic stress, protecting short rest breaks today can help prevent exhaustion from building up.',
    );
  }
  if (personal.includes('Sleep Disorder') && poorSleep) {
    historyNotes.push(
      'Since sleep has been a past challenge for you, try keeping your evening screen-free and gentle tonight to help reset your rhythm.',
    );
  }
  if (personal.includes('PTSD / Trauma') && (highStress || highOverwhelm || survey.moodEmotion === 'Anxious')) {
    historyNotes.push(
      'Given what you shared about past trauma, prioritize feeling safe and grounded—slow breathing or stepping into a quiet space may help.',
    );
  }
  if (personal.includes('OCD') && (survey.stressFactors.includes('Overthinking') || highStress)) {
    historyNotes.push(
      'With overthinking and your history with OCD, gently shifting focus to a small physical grounding task can ease looping thoughts.',
    );
  }
  if (personal.includes('ADHD') && (highOverwhelm || survey.motivationLevel === 'Slightly unmotivated' || survey.motivationLevel === 'Not motivated at all')) {
    historyNotes.push(
      'With ADHD in mind, breaking today into one tiny 10-minute step at a time can reduce mental friction and overwhelm.',
    );
  }
  if (personal.includes('Bipolar Disorder') && (poorSleep || survey.moodRating <= 3 || survey.moodRating >= 9)) {
    historyNotes.push(
      'Because sleep and strong mood shifts matter with your personal history, staying steady with your daily routine and tracking patterns over time is especially valuable.',
    );
  }

  if (historyNotes.length === 0 && personal.length > 0) {
    historyNotes.push(
      `Your profile includes past experience with ${personal.slice(0, 3).join(', ')}. Regular check-ins like this help you spot changes early.`,
    );
  }

  if (family.length > 0) {
    const familyLabel = family.slice(0, 3).join(', ');
    if (lowMood || highStress || poorSleep) {
      historyNotes.push(
        `Since you noted a family history of ${familyLabel}, building steady stress-relief and sleep habits is an especially supportive long-term investment.`,
      );
    } else {
      historyNotes.push(
        `Even with a family history of ${familyLabel}, your steady routines and self-awareness help build lasting resilience.`,
      );
    }
  }

  let summary = '';
  if (survey.moodRating >= 7 && survey.stressRating <= 4) {
    summary = `Your mood (${survey.moodRating}/10) feels uplifting and your stress (${survey.stressRating}/10) is well within a calm range today.`;
  } else if (highStress || highOverwhelm) {
    summary = `Today carries extra load, with stress at ${survey.stressRating}/10 and overwhelm marked as "${survey.overwhelmLevel}".`;
  } else if (poorSleep) {
    summary = `Your rest (${survey.sleepHours}, ${survey.sleepQuality.toLowerCase()}) may be affecting how steady and energized you feel today.`;
  } else if (lowMood) {
    summary = `You noted feeling ${survey.moodEmotion.toLowerCase()} today (${survey.moodRating}/10). Giving yourself room to slow down is completely valid.`;
  } else {
    summary = `You checked in feeling ${survey.moodEmotion.toLowerCase()} with mood at ${survey.moodRating}/10 and stress at ${survey.stressRating}/10.`;
  }

  let careSuggestion =
    'Keep noticing these daily signals—small, consistent habits add up over time.';
  if (highStress || survey.moodEmotion === 'Anxious') {
    careSuggestion =
      'Try 2 minutes of 4-4-4-4 box breathing and step away from demanding tasks for a short pause.';
  } else if (poorSleep || lowEnergy) {
    careSuggestion =
      'Favor lighter priorities today, hydrate, and aim for a calm wind-down routine tonight.';
  } else if (lowMood && hasHistory) {
    careSuggestion =
      'Be gentle with yourself today. Consider journaling, a quiet walk, or speaking with a trusted friend or professional if low days persist.';
  }

  return {
    summary,
    historyContextNote: historyNotes.length > 0 ? historyNotes.join(' ') : null,
    signals,
    careSuggestion,
    hasPersonalOrFamilyHistory: hasHistory,
  };
}

export function getDynamicInsight(
  survey: DailySurveyRecord | null,
  profile?: Pick<UserProfile, 'personalHistory' | 'familyHistory'> | null,
): {
  headline: string;
  body: string;
} {
  if (!survey) {
    const personal = getActiveConditions(profile?.personalHistory);
    const family = getActiveConditions(profile?.familyHistory);
    if (personal.length > 0 || family.length > 0) {
      return {
        headline: 'Your personalized check-in is ready whenever you are.',
        body: 'MindMitra will gently factor in the wellness history you shared when reflecting on your daily mood, sleep, and stress.',
      };
    }
    return {
      headline: 'Your daily check-in is waiting whenever you are ready.',
      body: 'Take 2 quiet minutes to log your mood, sleep, stress, and energy to see personalized insights here.',
    };
  }

  const analysis = analyzeSurveyWithHistory(survey, profile);

  if (survey.moodRating >= 7 && survey.stressRating <= 4) {
    return {
      headline: `You seem to be in a positive mood today (${survey.moodEmotion}).`,
      body: analysis.historyContextNote
        ? `Your stress levels look steady. ${analysis.historyContextNote}`
        : 'Your stress levels look steady and manageable. Keep nurturing the routines that support you.',
    };
  }

  if (survey.stressRating >= 7 || survey.overwhelmLevel === 'Very much' || survey.overwhelmLevel === 'Extremely') {
    return {
      headline: 'Today feels a bit demanding—remember to pace yourself.',
      body: analysis.historyContextNote || `With stress at ${survey.stressRating}/10, even a 5-minute pause away from screens can help reset your focus.`,
    };
  }

  if (survey.sleepQuality === 'Poor' || survey.sleepQuality === 'Very poor' || survey.sleepHours === 'Less than 4 hours') {
    return {
      headline: 'Rest may be playing a big role in how today feels.',
      body: analysis.historyContextNote || 'Consider keeping your to-do list gentle today and setting aside a calm wind-down routine tonight.',
    };
  }

  if (survey.moodEmotion === 'Sad' || survey.moodEmotion === 'Anxious') {
    return {
      headline: `Thank you for noticing that you feel ${survey.moodEmotion.toLowerCase()} today.`,
      body: analysis.historyContextNote || 'Naming your emotions honestly is a meaningful step toward feeling more grounded.',
    };
  }

  return {
    headline: `Checking in with a ${survey.moodEmotion.toLowerCase()} mindset today.`,
    body: analysis.historyContextNote || `Your mood is ${survey.moodRating}/10 and stress is ${survey.stressRating}/10. Small mindful moments add up across the week.`,
  };
}

export function getDynamicRecommendation(
  survey: DailySurveyRecord | null,
  profile?: Pick<UserProfile, 'personalHistory' | 'familyHistory'> | null,
): {
  title: string;
  description: string;
  actionLabel: string;
  exerciseType: 'breathing' | 'reflection' | 'rest';
  image: string;
} {
  if (!survey) {
    return {
      title: 'Start with a quick 2-minute check-in',
      description: 'Answer a few gentle questions about your mood, sleep, and stress for tailored recommendations.',
      actionLabel: 'Take Survey',
      exerciseType: 'reflection',
      image: '/src/assets/images/mindmitra_step_checkin_1798006403329.jpg',
    };
  }

  const personal = getActiveConditions(profile?.personalHistory);

  if (survey.moodEmotion === 'Anxious' || survey.moodEmotion === 'Stressed' || survey.stressRating >= 6) {
    const tailoredNote = personal.includes('Anxiety') || personal.includes('Burnout / Chronic Stress')
      ? 'A gentle 4-4-4-4 box breathing cycle can help settle nervous tension based on your wellness profile.'
      : 'A gentle 4-4-4-4 box breathing cycle lowers tension and restores clarity.';
    return {
      title: 'Try a short guided breathing pause to calm your mind.',
      description: tailoredNote,
      actionLabel: 'Try Now',
      exerciseType: 'breathing',
      image: '/src/assets/images/mindmitra_step_meditate_1798006405303.jpg',
    };
  }

  if (survey.moodEmotion === 'Tired' || survey.sleepQuality === 'Poor' || survey.sleepQuality === 'Very poor') {
    const sleepNote = personal.includes('Sleep Disorder')
      ? 'Since sleep has been a past challenge, step away for 5 calm minutes and plan an earlier screen-free wind-down.'
      : 'Step away for 5 minutes, stretch your shoulders, and drink a glass of water.';
    return {
      title: 'Take a mindful screen-free rest break today.',
      description: sleepNote,
      actionLabel: 'Try Now',
      exerciseType: 'rest',
      image: '/src/assets/images/mindmitra_hero_window_1798006401635.jpg',
    };
  }

  return {
    title: 'Try a short meditation session to relax your mind and improve focus.',
    description: 'Pair your calm check-in with two quiet minutes of gratitude or steady breathing.',
    actionLabel: 'Try Now',
    exerciseType: 'breathing',
    image: '/src/assets/images/mindmitra_step_journal_1798006404050.jpg',
  };
}

export function sleepHoursToNumber(option?: SleepHoursOption): number | null {
  switch (option) {
    case 'Less than 4 hours':
      return 3.5;
    case '4–5 hours':
      return 4.5;
    case '6–7 hours':
      return 6.5;
    case '7–9 hours':
      return 8;
    case 'More than 9 hours':
      return 9.5;
    default:
      return null;
  }
}

export function getDynamicThought(
  latestSurvey: DailySurveyRecord | null,
  allSurveys: DailySurveyRecord[],
  latestJournalMood?: string | null,
): { line1: string; line2: string } {
  if (!latestSurvey && !latestJournalMood) {
    return {
      line1: 'You are stronger',
      line2: 'than you think ♡',
    };
  }

  const streak = calculateStreak(new Set(allSurveys.map((s) => s.dateKey)));

  if (!latestSurvey && latestJournalMood) {
    if (['Happy', 'Joyful', 'Grateful', 'Calm'].includes(latestJournalMood)) {
      return { line1: 'Hold onto this light', line2: 'you wrote into today ♡' };
    }
    if (['Sad', 'Anxious', 'Stressed', 'Frustrated'].includes(latestJournalMood)) {
      return { line1: 'Putting feelings on paper', line2: 'already makes them lighter ♡' };
    }
    return { line1: 'Every honest page', line2: 'is a quiet act of care ♡' };
  }

  if (latestSurvey) {
    const poorSleep =
      latestSurvey.sleepQuality === 'Poor' ||
      latestSurvey.sleepQuality === 'Very poor' ||
      latestSurvey.sleepHours === 'Less than 4 hours';

    if (latestSurvey.overwhelmLevel === 'Extremely' || latestSurvey.stressRating >= 8) {
      return { line1: 'One slow breath at a time,', line2: 'not everything is due today ♡' };
    }
    if (latestSurvey.moodEmotion === 'Anxious' || latestJournalMood === 'Anxious') {
      return { line1: 'You have survived every storm', line2: 'that worried you before ♡' };
    }
    if (latestSurvey.moodEmotion === 'Sad' || latestJournalMood === 'Sad') {
      return { line1: 'Gentle days are allowed too;', line2: 'be soft with yourself today ♡' };
    }
    if (latestSurvey.moodEmotion === 'Irritated' || latestJournalMood === 'Frustrated') {
      return { line1: 'Pause before you carry it—', line2: 'peace is worth protecting ♡' };
    }
    if (poorSleep || latestSurvey.energyLevel === 'Completely exhausted' || latestSurvey.moodEmotion === 'Tired') {
      return { line1: 'Rest is not giving up,', line2: 'it is how you return steady ♡' };
    }
    if (streak >= 5 && latestSurvey.moodRating >= 7) {
      return { line1: `${streak} days of showing up`, line2: 'for your own mind ♡' };
    }
    if (latestSurvey.moodRating >= 8 && latestSurvey.stressRating <= 4) {
      return { line1: 'Savor the ease of today—', line2: 'you earned this calm ♡' };
    }
    if (latestSurvey.moodEmotion === 'Calm') {
      return { line1: 'Quiet balance is', line2: 'its own kind of strength ♡' };
    }
    if (latestSurvey.stressRating >= 6) {
      return { line1: 'Small pauses soften', line2: 'even the heaviest days ♡' };
    }
    if (latestSurvey.moodRating >= 7) {
      return { line1: 'Let your steady joy', line2: 'guide the rest of today ♡' };
    }
  }

  return {
    line1: 'Progress can be quiet',
    line2: 'and still mean everything ♡',
  };
}
