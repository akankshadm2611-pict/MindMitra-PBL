import React, { useEffect, useRef, useState } from 'react';
import { deleteDoc, doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Loader2,
  Mic,
  Square,
  Trash2,
  Type,
  Video,
} from 'lucide-react';
import { LotusMark } from './LotusMark';
import { OperationType, db, handleFirestoreError } from '../lib/firebase';
import {
  ENERGY_OPTIONS,
  MOOD_OPTIONS,
  MOTIVATION_OPTIONS,
  OVERWHELM_OPTIONS,
  SLEEP_HOURS_OPTIONS,
  SLEEP_QUALITY_OPTIONS,
  STRESS_FACTOR_OPTIONS,
  energyToScore,
  getFollowUpQuestions,
  getGreetingForHour,
  getLocalDateKey,
} from '../lib/surveyData';
import type {
  DailySurveyRecord,
  EnergyLevelOption,
  MoodEmotion,
  MotivationLevelOption,
  OverwhelmLevelOption,
  ReflectionMode,
  SleepHoursOption,
  SleepQualityOption,
  StressFactorOption,
} from '../types/survey';

interface DailySurveyViewProps {
  uid: string;
  firstName: string;
  existingTodaySurvey?: DailySurveyRecord | null;
  onComplete: (record: DailySurveyRecord) => void;
  onSkip: () => void;
}

const STEP_TITLES = [
  'Mood',
  'Sleep',
  'Stress',
  'Energy',
  'Well-being',
  'Follow-up',
] as const;

export function DailySurveyView({
  uid,
  firstName,
  existingTodaySurvey = null,
  onComplete,
  onSkip,
}: DailySurveyViewProps) {
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5 | 6>(1);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [draftState, setDraftState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const draftHydratedRef = useRef(false);
  const hasUserEditedRef = useRef(false);
  const draftTimerRef = useRef<number | null>(null);

  // Q1 - Q10 state
  const [moodEmotion, setMoodEmotion] = useState<MoodEmotion | ''>(
    existingTodaySurvey?.moodEmotion || '',
  );
  const [moodRating, setMoodRating] = useState<number>(existingTodaySurvey?.moodRating || 7);
  const [sleepHours, setSleepHours] = useState<SleepHoursOption | ''>(
    existingTodaySurvey?.sleepHours || '',
  );
  const [sleepQuality, setSleepQuality] = useState<SleepQualityOption | ''>(
    existingTodaySurvey?.sleepQuality || '',
  );
  const [stressRating, setStressRating] = useState<number>(existingTodaySurvey?.stressRating || 4);
  const [stressFactors, setStressFactors] = useState<StressFactorOption[]>(
    existingTodaySurvey?.stressFactors || [],
  );
  const [stressOtherNote, setStressOtherNote] = useState(
    existingTodaySurvey?.stressOtherNote || '',
  );
  const [energyLevel, setEnergyLevel] = useState<EnergyLevelOption | ''>(
    existingTodaySurvey?.energyLevel || '',
  );
  const [motivationLevel, setMotivationLevel] = useState<MotivationLevelOption | ''>(
    existingTodaySurvey?.motivationLevel || '',
  );
  const [overwhelmLevel, setOverwhelmLevel] = useState<OverwhelmLevelOption | ''>(
    existingTodaySurvey?.overwhelmLevel || '',
  );
  const [reflectionMode, setReflectionMode] = useState<ReflectionMode>(
    existingTodaySurvey?.reflectionMode || 'text',
  );
  const [reflectionText, setReflectionText] = useState(existingTodaySurvey?.reflectionText || '');

  // Q10 Dual MediaRecorder state (Text + Video + Audio all shown together with graceful fallback)
  const [activeRecorder, setActiveRecorder] = useState<'audio' | 'video' | null>(null);
  const [videoSeconds, setVideoSeconds] = useState(existingTodaySurvey?.videoDurationSec || 0);
  const [audioSeconds, setAudioSeconds] = useState(existingTodaySurvey?.audioDurationSec || 0);
  const [videoPreviewUrl, setVideoPreviewUrl] = useState('');
  const [audioPreviewUrl, setAudioPreviewUrl] = useState('');
  const [videoError, setVideoError] = useState('');
  const [audioError, setAudioError] = useState('');
  const [videoDenied, setVideoDenied] = useState(false);
  const [audioDenied, setAudioDenied] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const liveVideoRef = useRef<HTMLVideoElement>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const activeRecorderRef = useRef<'audio' | 'video' | null>(null);

  // Dynamic follow-up answers
  const [followUpAnswers, setFollowUpAnswers] = useState<Record<string, string>>(
    existingTodaySurvey?.followUpAnswers || {},
  );

  const greeting = getGreetingForHour();
  const activeFollowUp = moodEmotion ? getFollowUpQuestions(moodEmotion) : null;
  const todayDateKey = getLocalDateKey();

  // Hydrate any in-progress draft saved earlier today
  useEffect(() => {
    let active = true;
    const loadDraft = async () => {
      if (existingTodaySurvey) {
        draftHydratedRef.current = true;
        return;
      }
      try {
        const snap = await getDoc(doc(db, 'users', uid, 'drafts', 'daily'));
        if (!active || !snap.exists()) return;
        const data = snap.data() as Record<string, unknown>;
        if (data.dateKey !== todayDateKey) return;

        if (typeof data.step === 'number' && data.step >= 1 && data.step <= 6) {
          setStep(data.step as 1 | 2 | 3 | 4 | 5 | 6);
        }
        if (typeof data.moodEmotion === 'string' && data.moodEmotion) {
          setMoodEmotion(data.moodEmotion as MoodEmotion);
        }
        if (typeof data.moodRating === 'number' && data.moodRating >= 1 && data.moodRating <= 10) {
          setMoodRating(data.moodRating);
        }
        if (typeof data.sleepHours === 'string' && data.sleepHours) {
          setSleepHours(data.sleepHours as SleepHoursOption);
        }
        if (typeof data.sleepQuality === 'string' && data.sleepQuality) {
          setSleepQuality(data.sleepQuality as SleepQualityOption);
        }
        if (
          typeof data.stressRating === 'number' &&
          data.stressRating >= 1 &&
          data.stressRating <= 10
        ) {
          setStressRating(data.stressRating);
        }
        if (Array.isArray(data.stressFactors)) {
          setStressFactors(data.stressFactors as StressFactorOption[]);
        }
        if (typeof data.stressOtherNote === 'string') {
          setStressOtherNote(data.stressOtherNote);
        }
        if (typeof data.energyLevel === 'string' && data.energyLevel) {
          setEnergyLevel(data.energyLevel as EnergyLevelOption);
        }
        if (typeof data.motivationLevel === 'string' && data.motivationLevel) {
          setMotivationLevel(data.motivationLevel as MotivationLevelOption);
        }
        if (typeof data.overwhelmLevel === 'string' && data.overwhelmLevel) {
          setOverwhelmLevel(data.overwhelmLevel as OverwhelmLevelOption);
        }
        if (
          data.reflectionMode === 'text' ||
          data.reflectionMode === 'audio' ||
          data.reflectionMode === 'video'
        ) {
          setReflectionMode(data.reflectionMode);
        }
        if (typeof data.reflectionText === 'string') {
          setReflectionText(data.reflectionText);
        }
        if (data.followUpAnswers && typeof data.followUpAnswers === 'object') {
          setFollowUpAnswers(data.followUpAnswers as Record<string, string>);
        }
        setDraftState('saved');
      } catch {
        // Non-blocking: draft restore is best-effort
      } finally {
        if (active) {
          draftHydratedRef.current = true;
        }
      }
    };
    void loadDraft();
    return () => {
      active = false;
    };
  }, [uid, todayDateKey, existingTodaySurvey]);

  // Debounced live auto-save of survey draft to Firestore on any modification
  useEffect(() => {
    if (!draftHydratedRef.current || !hasUserEditedRef.current || saving) return;

    if (draftTimerRef.current !== null) {
      window.clearTimeout(draftTimerRef.current);
    }

    draftTimerRef.current = window.setTimeout(async () => {
      setDraftState('saving');
      const draftPayload: Record<string, unknown> = {
        uid,
        dateKey: todayDateKey,
        step,
        moodRating,
        stressRating,
        reflectionMode,
        updatedAt: serverTimestamp(),
      };
      if (moodEmotion) draftPayload.moodEmotion = moodEmotion;
      if (sleepHours) draftPayload.sleepHours = sleepHours;
      if (sleepQuality) draftPayload.sleepQuality = sleepQuality;
      if (stressFactors.length > 0) draftPayload.stressFactors = stressFactors.slice(0, 10);
      if (stressOtherNote.trim()) draftPayload.stressOtherNote = stressOtherNote.trim().slice(0, 200);
      if (energyLevel) draftPayload.energyLevel = energyLevel;
      if (motivationLevel) draftPayload.motivationLevel = motivationLevel;
      if (overwhelmLevel) draftPayload.overwhelmLevel = overwhelmLevel;
      if (reflectionText.trim()) draftPayload.reflectionText = reflectionText.trim().slice(0, 2000);

      const cleanFollowUps: Record<string, string> = {};
      Object.entries(followUpAnswers)
        .slice(0, 10)
        .forEach(([k, v]) => {
          const trimmed = v.trim().slice(0, 500);
          if (trimmed) cleanFollowUps[k] = trimmed;
        });
      if (Object.keys(cleanFollowUps).length > 0) {
        draftPayload.followUpAnswers = cleanFollowUps;
      }

      try {
        await setDoc(doc(db, 'users', uid, 'drafts', 'daily'), draftPayload);
        setDraftState('saved');
      } catch {
        setDraftState('idle');
      }
    }, 800);

    return () => {
      if (draftTimerRef.current !== null) {
        window.clearTimeout(draftTimerRef.current);
      }
    };
  }, [
    uid,
    todayDateKey,
    step,
    moodEmotion,
    moodRating,
    sleepHours,
    sleepQuality,
    stressRating,
    stressFactors,
    stressOtherNote,
    energyLevel,
    motivationLevel,
    overwhelmLevel,
    reflectionMode,
    reflectionText,
    followUpAnswers,
    saving,
  ]);

  const stopMediaTracks = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    if (liveVideoRef.current) {
      liveVideoRef.current.srcObject = null;
    }
  };

  useEffect(() => {
    return () => {
      stopMediaTracks();
      if (videoPreviewUrl) URL.revokeObjectURL(videoPreviewUrl);
      if (audioPreviewUrl) URL.revokeObjectURL(audioPreviewUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const clearRecordedMedia = (kind: 'audio' | 'video') => {
    if (activeRecorderRef.current === kind) {
      stopMediaTracks();
      activeRecorderRef.current = null;
      setActiveRecorder(null);
    }
    if (kind === 'video') {
      if (videoPreviewUrl) URL.revokeObjectURL(videoPreviewUrl);
      setVideoPreviewUrl('');
      setVideoSeconds(0);
      setVideoError('');
    } else {
      if (audioPreviewUrl) URL.revokeObjectURL(audioPreviewUrl);
      setAudioPreviewUrl('');
      setAudioSeconds(0);
      setAudioError('');
    }
  };

  const handleStopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    activeRecorderRef.current = null;
    setActiveRecorder(null);
  };

  const handleStartRecording = async (kind: 'audio' | 'video') => {
    if (activeRecorderRef.current) {
      handleStopRecording();
    }
    clearRecordedMedia(kind);

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      const msg = `${kind === 'video' ? 'Camera' : 'Microphone'} recording is not available in this browser. We will continue with the accessible inputs.`;
      if (kind === 'video') {
        setVideoDenied(true);
        setVideoError(msg);
      } else {
        setAudioDenied(true);
        setAudioError(msg);
      }
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia(
        kind === 'video' ? { audio: true, video: true } : { audio: true },
      );
      if (kind === 'video') setVideoDenied(false);
      else setAudioDenied(false);

      mediaStreamRef.current = stream;
      activeRecorderRef.current = kind;
      setActiveRecorder(kind);
      markEdited();
      setReflectionMode(kind);

      if (kind === 'video' && liveVideoRef.current) {
        liveVideoRef.current.srcObject = stream;
      }

      chunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };

      recorder.onstop = () => {
        const mimeType = kind === 'video' ? 'video/webm' : 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: mimeType });
        const url = URL.createObjectURL(blob);
        if (kind === 'video') setVideoPreviewUrl(url);
        else setAudioPreviewUrl(url);
        stopMediaTracks();
        activeRecorderRef.current = null;
        setActiveRecorder(null);
      };

      recorder.start();
      const startedAt = Date.now();
      timerRef.current = window.setInterval(() => {
        const elapsed = Math.min(Math.floor((Date.now() - startedAt) / 1000), 600);
        if (kind === 'video') setVideoSeconds(elapsed);
        else setAudioSeconds(elapsed);
        if (elapsed >= 180) {
          recorder.stop();
        }
      }, 500);
    } catch {
      stopMediaTracks();
      activeRecorderRef.current = null;
      setActiveRecorder(null);
      const msg =
        kind === 'video'
          ? 'Camera access was denied or unavailable. Only accessible inputs will be used.'
          : 'Microphone access was denied or unavailable. Only accessible inputs will be used.';
      if (kind === 'video') {
        setVideoDenied(true);
        setVideoError(msg);
      } else {
        setAudioDenied(true);
        setAudioError(msg);
      }
    }
  };

  const markEdited = () => {
    hasUserEditedRef.current = true;
    setDraftState('idle');
  };

  const toggleStressFactor = (factor: StressFactorOption) => {
    markEdited();
    setStressFactors((prev) => {
      if (factor === 'No particular reason') {
        return prev.includes(factor) ? [] : [factor];
      }
      const withoutNone = prev.filter((item) => item !== 'No particular reason');
      return withoutNone.includes(factor)
        ? withoutNone.filter((item) => item !== factor)
        : [...withoutNone, factor];
    });
  };

  const handleNext = () => {
    setError('');
    if (step === 1) {
      if (!moodEmotion) {
        setError('Please pick how you are feeling right now.');
        return;
      }
      markEdited();
      setStep(2);
    } else if (step === 2) {
      if (!sleepHours || !sleepQuality) {
        setError('Please select both your sleep hours and sleep quality.');
        return;
      }
      markEdited();
      setStep(3);
    } else if (step === 3) {
      if (stressFactors.length === 0) {
        setError('Please select at least one option (or "No particular reason").');
        return;
      }
      markEdited();
      setStep(4);
    } else if (step === 4) {
      if (!energyLevel || !motivationLevel) {
        setError('Please select both your energy and motivation levels.');
        return;
      }
      markEdited();
      setStep(5);
    } else if (step === 5) {
      if (!overwhelmLevel) {
        setError('Please select how mentally overwhelmed you feel today.');
        return;
      }
      if (activeRecorder) {
        handleStopRecording();
      }
      markEdited();
      setStep(6);
    }
  };

  const handleFinish = async () => {
    setError('');
    if (!moodEmotion || !sleepHours || !sleepQuality || !energyLevel || !motivationLevel || !overwhelmLevel) {
      setError('Some earlier questions are missing. Please go back and complete them.');
      return;
    }

    setSaving(true);
    const dateKey = getLocalDateKey();
    const surveyPath = `users/${uid}/surveys/${dateKey}`;

    const cleanFollowUps: Record<string, string> = {};
    Object.entries(followUpAnswers).forEach(([key, val]) => {
      const trimmed = val.trim().slice(0, 500);
      if (trimmed) cleanFollowUps[key] = trimmed;
    });

    const rootCauseSummary = (
      cleanFollowUps.sad_root_reason ||
      cleanFollowUps.stressed_cause ||
      cleanFollowUps.anxious_worried ||
      cleanFollowUps.irritated_event ||
      cleanFollowUps.happy_reason ||
      cleanFollowUps.tired_type ||
      cleanFollowUps.neutral_start ||
      ''
    ).slice(0, 500);

    const energyScore = energyToScore(energyLevel);
    const cleanReflection = reflectionText.trim().slice(0, 2000);
    const cleanOther = stressFactors.includes('Other')
      ? stressOtherNote.trim().slice(0, 200)
      : '';

    const derivedMode: ReflectionMode =
      videoSeconds > 0 ? 'video' : audioSeconds > 0 ? 'audio' : 'text';
    const maxMediaSec = Math.min(Math.max(videoSeconds, audioSeconds), 600);

    const sharedFields: Record<string, unknown> = {
      moodEmotion,
      moodRating,
      sleepHours,
      sleepQuality,
      stressRating,
      stressFactors,
      energyLevel,
      energyScore,
      motivationLevel,
      overwhelmLevel,
      reflectionMode: derivedMode,
      followUpAnswers: cleanFollowUps,
      updatedAt: serverTimestamp(),
    };

    if (cleanOther) sharedFields.stressOtherNote = cleanOther;
    if (cleanReflection) sharedFields.reflectionText = cleanReflection;
    if (maxMediaSec > 0) sharedFields.mediaDurationSec = maxMediaSec;
    if (audioSeconds > 0) sharedFields.audioDurationSec = Math.min(Math.round(audioSeconds), 600);
    if (videoSeconds > 0) sharedFields.videoDurationSec = Math.min(Math.round(videoSeconds), 600);
    if (rootCauseSummary) sharedFields.rootCauseSummary = rootCauseSummary;

    try {
      const docRef = doc(db, 'users', uid, 'surveys', dateKey);
      const existingSnap = await getDoc(docRef);

      if (existingSnap.exists()) {
        await updateDoc(docRef, sharedFields);
      } else {
        await setDoc(docRef, {
          ...sharedFields,
          uid,
          dateKey,
          completedAt: serverTimestamp(),
        });
      }

      // Clear temporary draft once the daily survey is finalized
      await deleteDoc(doc(db, 'users', uid, 'drafts', 'daily')).catch(() => {});

      const savedRecord: DailySurveyRecord = {
        uid,
        dateKey,
        moodEmotion,
        moodRating,
        sleepHours,
        sleepQuality,
        stressRating,
        stressFactors,
        ...(cleanOther ? { stressOtherNote: cleanOther } : {}),
        energyLevel,
        energyScore,
        motivationLevel,
        overwhelmLevel,
        reflectionMode: derivedMode,
        ...(cleanReflection ? { reflectionText: cleanReflection } : {}),
        ...(maxMediaSec > 0 ? { mediaDurationSec: maxMediaSec } : {}),
        ...(audioSeconds > 0 ? { audioDurationSec: Math.min(Math.round(audioSeconds), 600) } : {}),
        ...(videoSeconds > 0 ? { videoDurationSec: Math.min(Math.round(videoSeconds), 600) } : {}),
        followUpAnswers: cleanFollowUps,
        ...(rootCauseSummary ? { rootCauseSummary } : {}),
      };

      onComplete(savedRecord);
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.WRITE, surveyPath);
      } catch {
        setError('Could not save your daily check-in right now. Please try again.');
      }
    } finally {
      setSaving(false);
    }
  };

  const formatDuration = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div className="min-h-screen w-full bg-[#F7F3EC] px-4 py-6 sm:px-6 sm:py-10">
      <div className="mx-auto max-w-2xl">
        {/* Top bar */}
        <div className="mb-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <LotusMark className="h-9 w-9 shrink-0" />
            <span className="font-serif text-xl font-medium text-[#1E1B18]">MindMitra</span>
          </div>

          <div className="flex items-center gap-3">
            {draftState === 'saving' && (
              <span className="hidden items-center gap-1 text-xs text-[#736A60] sm:inline-flex">
                <Loader2 className="h-3 w-3 animate-spin" />
                Saving…
              </span>
            )}
            {draftState === 'saved' && (
              <span className="hidden items-center gap-1 text-xs text-[#486B4A] sm:inline-flex">
                <Check className="h-3 w-3" />
                Draft saved
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                stopMediaTracks();
                onSkip();
              }}
              className="whitespace-nowrap rounded-full border border-[#DCD3C8] bg-white/80 px-4 py-1.5 text-sm font-medium text-[#574F46] transition-colors hover:border-[#C86D51] hover:text-[#C86D51]"
            >
              Skip for now
            </button>
          </div>
        </div>

        {/* Main Card */}
        <div className="rounded-3xl border border-[#EAE2D8] bg-white/95 p-6 shadow-[0_18px_50px_rgba(30,27,24,0.08)] sm:p-8">
          {/* Welcome Header */}
          <div className="mb-6 border-b border-[#EFE8DF] pb-5">
            <p className="text-xs font-medium text-[#5C755D]">2-minute daily check-in</p>
            <h1 className="mt-1 font-serif text-2xl font-medium text-[#1E1B18] sm:text-[28px]">
              {greeting} {firstName ? `Welcome back, ${firstName}.` : 'Welcome back to MindMitra.'}
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-[#574F46]">
              Let&apos;s take a moment to check in with yourself today. How are you feeling?
            </p>
          </div>

          {/* Step progress */}
          <div className="mb-7 flex items-center gap-1.5 sm:gap-2">
            {STEP_TITLES.map((label, idx) => {
              const num = idx + 1;
              const isDone = step > num;
              const isCurrent = step === num;
              return (
                <div key={label} className="flex flex-1 flex-col gap-1.5">
                  <div
                    className={`h-1.5 rounded-full transition-colors ${
                      isDone ? 'bg-[#5C755D]' : isCurrent ? 'bg-[#C86D51]' : 'bg-[#E6DED3]'
                    }`}
                  />
                  <span
                    className={`hidden text-center text-[11px] font-medium sm:block ${
                      isCurrent ? 'text-[#1E1B18]' : isDone ? 'text-[#4E684F]' : 'text-[#8C8277]'
                    }`}
                  >
                    {label}
                  </span>
                </div>
              );
            })}
          </div>

          {/* -------- STEP 1: Mood Assessment -------- */}
          {step === 1 && (
            <div className="space-y-7">
              <div>
                <h2 className="font-sans text-base font-semibold text-[#1E1B18]">
                  Q1. How are you feeling right now?
                </h2>
                <div className="mt-3 grid grid-cols-3 gap-2.5 sm:gap-3">
                  {MOOD_OPTIONS.map((opt) => {
                    const selected = moodEmotion === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => {
                          markEdited();
                          setMoodEmotion(opt.value);
                        }}
                        className={`flex flex-col items-center justify-center rounded-2xl border px-2 py-3.5 text-center transition-all ${
                          selected
                            ? 'border-[#C86D51] bg-[#C86D51]/10 shadow-sm'
                            : 'border-[#E6DDD2] bg-[#FAF7F2] hover:border-[#C86D51]/50 hover:bg-white'
                        }`}
                      >
                        <span className="text-2xl sm:text-[26px]" role="img" aria-label={opt.label}>
                          {opt.emoji}
                        </span>
                        <span className="mt-1.5 text-xs font-medium text-[#2A241E] sm:text-[13px]">
                          {opt.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="font-sans text-base font-semibold text-[#1E1B18]">
                    Q2. How would you rate your overall mood today?
                  </h2>
                  <span className="text-sm font-semibold text-[#C86D51] tabular-nums">
                    {moodRating} / 10
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap justify-between gap-1.5 sm:flex-nowrap">
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => {
                        markEdited();
                        setMoodRating(num);
                      }}
                      className={`flex h-10 w-10 items-center justify-center rounded-full border text-sm font-medium tabular-nums transition-all sm:flex-1 ${
                        moodRating === num
                          ? 'border-[#5C755D] bg-[#5C755D] text-white shadow-sm'
                          : 'border-[#E3DBD0] bg-[#FAF7F2] text-[#3F3933] hover:border-[#5C755D]/60'
                      }`}
                    >
                      {num}
                    </button>
                  ))}
                </div>
                <div className="mt-1.5 flex justify-between text-xs text-[#736A60]">
                  <span>Very low</span>
                  <span>Excellent</span>
                </div>
              </div>
            </div>
          )}

          {/* -------- STEP 2: Sleep Assessment -------- */}
          {step === 2 && (
            <div className="space-y-7">
              <div>
                <h2 className="font-sans text-base font-semibold text-[#1E1B18]">
                  Q3. How many hours did you sleep last night?
                </h2>
                <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {SLEEP_HOURS_OPTIONS.map((option) => (
                    <button
                      key={option}
                      type="button"
                      onClick={() => {
                        markEdited();
                        setSleepHours(option);
                      }}
                      className={`flex items-center justify-between rounded-xl border px-4 py-3 text-left text-sm font-medium transition-colors ${
                        sleepHours === option
                          ? 'border-[#6388B5] bg-[#E8F1FA] text-[#284569]'
                          : 'border-[#E6DDD2] bg-[#FAF7F2] text-[#2A241E] hover:border-[#6388B5]/50'
                      }`}
                    >
                      <span>{option}</span>
                      {sleepHours === option && <Check className="h-4 w-4 shrink-0" />}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <h2 className="font-sans text-base font-semibold text-[#1E1B18]">
                  Q4. How would you describe your sleep quality?
                </h2>
                <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                  {SLEEP_QUALITY_OPTIONS.map((option) => (
                    <button
                      key={option}
                      type="button"
                      onClick={() => {
                        markEdited();
                        setSleepQuality(option);
                      }}
                      className={`rounded-xl border px-3 py-3 text-center text-sm font-medium transition-colors ${
                        sleepQuality === option
                          ? 'border-[#6388B5] bg-[#E8F1FA] text-[#284569]'
                          : 'border-[#E6DDD2] bg-[#FAF7F2] text-[#2A241E] hover:border-[#6388B5]/50'
                      }`}
                    >
                      {option}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* -------- STEP 3: Stress Assessment -------- */}
          {step === 3 && (
            <div className="space-y-7">
              <div>
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="font-sans text-base font-semibold text-[#1E1B18]">
                    Q5. How stressed are you feeling right now?
                  </h2>
                  <span className="text-sm font-semibold text-[#8A6DBB] tabular-nums">
                    {stressRating} / 10
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap justify-between gap-1.5 sm:flex-nowrap">
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => {
                        markEdited();
                        setStressRating(num);
                      }}
                      className={`flex h-10 w-10 items-center justify-center rounded-full border text-sm font-medium tabular-nums transition-all sm:flex-1 ${
                        stressRating === num
                          ? 'border-[#8F74BC] bg-[#8F74BC] text-white shadow-sm'
                          : 'border-[#E3DBD0] bg-[#FAF7F2] text-[#3F3933] hover:border-[#8F74BC]/60'
                      }`}
                    >
                      {num}
                    </button>
                  ))}
                </div>
                <div className="mt-1.5 flex justify-between text-xs text-[#736A60]">
                  <span>No stress</span>
                  <span>Extreme stress</span>
                </div>
              </div>

              <div>
                <h2 className="font-sans text-base font-semibold text-[#1E1B18]">
                  Q6. What is contributing most to your stress today?
                </h2>
                <p className="mt-0.5 text-xs text-[#736A60]">Select all that apply</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {STRESS_FACTOR_OPTIONS.map((factor) => {
                    const selected = stressFactors.includes(factor);
                    return (
                      <button
                        key={factor}
                        type="button"
                        onClick={() => toggleStressFactor(factor)}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-medium transition-colors sm:text-sm ${
                          selected
                            ? 'border-[#8F74BC] bg-[#EFEAF8] text-[#4C3970]'
                            : 'border-[#E3DBD0] bg-[#FAF7F2] text-[#3F3933] hover:border-[#8F74BC]/50'
                        }`}
                      >
                        {selected && <Check className="h-3.5 w-3.5 shrink-0" />}
                        <span>{factor}</span>
                      </button>
                    );
                  })}
                </div>
                {stressFactors.includes('Other') && (
                  <input
                    type="text"
                    value={stressOtherNote}
                    onChange={(event) => {
                      markEdited();
                      setStressOtherNote(event.target.value);
                    }}
                    placeholder="Briefly mention what else is causing stress..."
                    maxLength={200}
                    className="mt-3 w-full rounded-xl border border-[#DCD4CA] bg-[#FAF7F2] px-3.5 py-2.5 text-sm text-[#1E1B18] focus:border-[#C86D51] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#C86D51]/20"
                  />
                )}
              </div>
            </div>
          )}

          {/* -------- STEP 4: Energy & Motivation -------- */}
          {step === 4 && (
            <div className="space-y-7">
              <div>
                <h2 className="font-sans text-base font-semibold text-[#1E1B18]">
                  Q7. How energetic do you feel today?
                </h2>
                <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {ENERGY_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        markEdited();
                        setEnergyLevel(opt.value);
                      }}
                      className={`flex items-center justify-between rounded-xl border px-4 py-3 text-left text-sm font-medium transition-colors ${
                        energyLevel === opt.value
                          ? 'border-[#DF8A52] bg-[#FCF0E6] text-[#7D421C]'
                          : 'border-[#E6DDD2] bg-[#FAF7F2] text-[#2A241E] hover:border-[#DF8A52]/50'
                      }`}
                    >
                      <span>{opt.value}</span>
                      {energyLevel === opt.value && <Check className="h-4 w-4 shrink-0" />}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <h2 className="font-sans text-base font-semibold text-[#1E1B18]">
                  Q8. How motivated are you to complete today&apos;s tasks?
                </h2>
                <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {MOTIVATION_OPTIONS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => {
                        markEdited();
                        setMotivationLevel(opt);
                      }}
                      className={`flex items-center justify-between rounded-xl border px-4 py-3 text-left text-sm font-medium transition-colors ${
                        motivationLevel === opt
                          ? 'border-[#5C755D] bg-[#E8F1E5] text-[#2D4730]'
                          : 'border-[#E6DDD2] bg-[#FAF7F2] text-[#2A241E] hover:border-[#5C755D]/50'
                      }`}
                    >
                      <span>{opt}</span>
                      {motivationLevel === opt && <Check className="h-4 w-4 shrink-0" />}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* -------- STEP 5: Emotional Well-being + Q10 Input Modes -------- */}
          {step === 5 && (
            <div className="space-y-7">
              <div>
                <h2 className="font-sans text-base font-semibold text-[#1E1B18]">
                  Q9. How mentally overwhelmed are you feeling today?
                </h2>
                <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                  {OVERWHELM_OPTIONS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => {
                        markEdited();
                        setOverwhelmLevel(opt);
                      }}
                      className={`rounded-xl border px-3 py-3 text-center text-sm font-medium transition-colors ${
                        overwhelmLevel === opt
                          ? 'border-[#C86D51] bg-[#C86D51]/12 text-[#8C3D25]'
                          : 'border-[#E6DDD2] bg-[#FAF7F2] text-[#2A241E] hover:border-[#C86D51]/50'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <h2 className="font-sans text-base font-semibold text-[#1E1B18]">
                    Q10. Is there anything on your mind that you would like to share?
                  </h2>
                  <p className="mt-0.5 text-xs text-[#736A60]">
                    You can share through text, video, and audio. If camera or microphone access is
                    denied, we will simply use whichever inputs are accessible.
                  </p>
                </div>

                {/* 1. Text Response */}
                <div className="rounded-2xl border border-[#E3DBD0] bg-[#FAF7F2] p-4">
                  <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-[#1E1B18]">
                    <Type className="h-4 w-4 text-[#5C755D]" />
                    <span>1. Write your response</span>
                  </div>
                  <textarea
                    rows={3}
                    maxLength={2000}
                    value={reflectionText}
                    onChange={(event) => {
                      markEdited();
                      setReflectionText(event.target.value);
                    }}
                    placeholder="Type freely about how you are feeling today..."
                    className="w-full resize-none rounded-xl border border-[#DCD4CA] bg-white p-3 text-sm leading-relaxed text-[#1E1B18] placeholder-[#8C8277] focus:border-[#C86D51] focus:outline-none focus:ring-2 focus:ring-[#C86D51]/20"
                  />
                </div>

                {/* 2. Video Response */}
                <div className="rounded-2xl border border-[#E3DBD0] bg-[#FAF7F2] p-4">
                  <div className="mb-2.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm font-semibold text-[#1E1B18]">
                      <Video className="h-4 w-4 text-[#8F74BC]" />
                      <span>2. Record a video reflection</span>
                    </div>
                    {videoSeconds > 0 && activeRecorder !== 'video' && (
                      <span className="text-[11px] font-medium tabular-nums text-[#4E684F]">
                        Recorded {formatDuration(videoSeconds)}
                      </span>
                    )}
                    {videoDenied && (
                      <span className="text-[11px] font-medium text-[#8C6D4F]">Skipped (no access)</span>
                    )}
                  </div>

                  {activeRecorder === 'video' && (
                    <video
                      ref={liveVideoRef}
                      autoPlay
                      muted
                      playsInline
                      className="mx-auto mb-3 aspect-video w-full max-w-sm rounded-xl bg-[#1E1B18] object-cover"
                    />
                  )}
                  {videoPreviewUrl && activeRecorder !== 'video' && (
                    <video
                      controls
                      src={videoPreviewUrl}
                      className="mx-auto mb-3 aspect-video w-full max-w-sm rounded-xl bg-[#1E1B18]"
                    />
                  )}

                  <div className="flex flex-wrap items-center gap-2.5">
                    {activeRecorder === 'video' ? (
                      <button
                        type="button"
                        onClick={handleStopRecording}
                        className="inline-flex items-center gap-2 rounded-full bg-[#C86D51] px-4 py-2 text-xs font-medium text-white shadow-sm hover:bg-[#B35A3F]"
                      >
                        <Square className="h-3.5 w-3.5 fill-current" />
                        <span>Stop video ({formatDuration(videoSeconds)})</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleStartRecording('video')}
                        className="inline-flex items-center gap-2 rounded-full bg-[#5C755D] px-4 py-2 text-xs font-medium text-white shadow-sm hover:bg-[#4B624C]"
                      >
                        <Video className="h-3.5 w-3.5" />
                        <span>
                          {videoPreviewUrl ? 'Re-record video' : videoDenied ? 'Retry camera' : 'Start video recording'}
                        </span>
                      </button>
                    )}

                    {videoPreviewUrl && activeRecorder !== 'video' && (
                      <button
                        type="button"
                        onClick={() => clearRecordedMedia('video')}
                        className="inline-flex items-center gap-1 rounded-full border border-[#DCD4CA] bg-white px-3.5 py-1.5 text-xs text-[#9F3D22] hover:border-[#C86D51]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Remove</span>
                      </button>
                    )}
                  </div>

                  {videoError && (
                    <p className="mt-2 text-xs text-[#8C4D32]" role="status">
                      {videoError}
                    </p>
                  )}
                </div>

                {/* 3. Audio Response */}
                <div className="rounded-2xl border border-[#E3DBD0] bg-[#FAF7F2] p-4">
                  <div className="mb-2.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm font-semibold text-[#1E1B18]">
                      <Mic className="h-4 w-4 text-[#C86D51]" />
                      <span>3. Record an audio note</span>
                    </div>
                    {audioSeconds > 0 && activeRecorder !== 'audio' && (
                      <span className="text-[11px] font-medium tabular-nums text-[#4E684F]">
                        Recorded {formatDuration(audioSeconds)}
                      </span>
                    )}
                    {audioDenied && (
                      <span className="text-[11px] font-medium text-[#8C6D4F]">Skipped (no access)</span>
                    )}
                  </div>

                  {audioPreviewUrl && activeRecorder !== 'audio' && (
                    <audio controls src={audioPreviewUrl} className="mb-3 w-full max-w-sm" />
                  )}

                  <div className="flex flex-wrap items-center gap-2.5">
                    {activeRecorder === 'audio' ? (
                      <button
                        type="button"
                        onClick={handleStopRecording}
                        className="inline-flex items-center gap-2 rounded-full bg-[#C86D51] px-4 py-2 text-xs font-medium text-white shadow-sm hover:bg-[#B35A3F]"
                      >
                        <Square className="h-3.5 w-3.5 fill-current" />
                        <span>Stop audio ({formatDuration(audioSeconds)})</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleStartRecording('audio')}
                        className="inline-flex items-center gap-2 rounded-full bg-[#C86D51] px-4 py-2 text-xs font-medium text-white shadow-sm hover:bg-[#B35A3F]"
                      >
                        <Mic className="h-3.5 w-3.5" />
                        <span>
                          {audioPreviewUrl ? 'Re-record audio' : audioDenied ? 'Retry microphone' : 'Start audio recording'}
                        </span>
                      </button>
                    )}

                    {audioPreviewUrl && activeRecorder !== 'audio' && (
                      <button
                        type="button"
                        onClick={() => clearRecordedMedia('audio')}
                        className="inline-flex items-center gap-1 rounded-full border border-[#DCD4CA] bg-white px-3.5 py-1.5 text-xs text-[#9F3D22] hover:border-[#C86D51]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Remove</span>
                      </button>
                    )}
                  </div>

                  {audioError && (
                    <p className="mt-2 text-xs text-[#8C4D32]" role="status">
                      {audioError}
                    </p>
                  )}
                </div>

                <p className="text-[11px] text-[#7A7168]">
                  Recordings stay private on this device for preview; only check-in durations are saved.
                </p>
              </div>
            </div>
          )}

          {/* -------- STEP 6: Dynamic Mood-Based Follow-up Questions -------- */}
          {step === 6 && activeFollowUp && (
            <div className="space-y-5">
              <div className="rounded-2xl border border-[#DFE6DB] bg-[#EDF3EB] p-4">
                <p className="text-xs font-medium text-[#4E684F]">
                  Follow-up based on feeling {moodEmotion}
                </p>
                <h2 className="mt-1 font-serif text-xl font-medium text-[#1E1B18]">
                  {activeFollowUp.title}
                </h2>
                <p className="mt-1 text-sm text-[#4F4841]">{activeFollowUp.subtitle}</p>
              </div>

              {activeFollowUp.questions.map((q) => (
                <div key={q.id}>
                  <label
                    htmlFor={`fu-${q.id}`}
                    className="mb-2 block text-sm font-medium text-[#1E1B18]"
                  >
                    {q.prompt}
                  </label>

                  {q.kind === 'text' && (
                    <input
                      id={`fu-${q.id}`}
                      type="text"
                      maxLength={400}
                      value={followUpAnswers[q.id] || ''}
                      onChange={(event) => {
                        markEdited();
                        setFollowUpAnswers((prev) => ({ ...prev, [q.id]: event.target.value }));
                      }}
                      placeholder={q.placeholder || 'Optional reflection...'}
                      className="w-full rounded-xl border border-[#DCD4CA] bg-[#FAF7F2] px-3.5 py-2.5 text-sm text-[#1E1B18] placeholder-[#8C8277] focus:border-[#C86D51] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#C86D51]/20"
                    />
                  )}

                  {q.kind === 'yesno' && (
                    <div className="flex gap-2.5">
                      {['Yes', 'No'].map((choice) => {
                        const selected = followUpAnswers[q.id] === choice;
                        return (
                          <button
                            key={choice}
                            type="button"
                            onClick={() => {
                              markEdited();
                              setFollowUpAnswers((prev) => ({ ...prev, [q.id]: choice }));
                            }}
                            className={`rounded-full border px-5 py-2 text-sm font-medium transition-colors ${
                              selected
                                ? 'border-[#5C755D] bg-[#5C755D] text-white'
                                : 'border-[#DCD4CA] bg-[#FAF7F2] text-[#2A241E] hover:border-[#5C755D]'
                            }`}
                          >
                            {choice}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {q.kind === 'chips' && q.chips && (
                    <div className="flex flex-wrap gap-2">
                      {q.chips.map((chip) => {
                        const selected = followUpAnswers[q.id] === chip;
                        return (
                          <button
                            key={chip}
                            type="button"
                            onClick={() => {
                              markEdited();
                              setFollowUpAnswers((prev) => ({ ...prev, [q.id]: chip }));
                            }}
                            className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors sm:text-sm ${
                              selected
                                ? 'border-[#C86D51] bg-[#C86D51]/12 text-[#8C3D25]'
                                : 'border-[#E3DBD0] bg-[#FAF7F2] text-[#3F3933] hover:border-[#C86D51]/50'
                            }`}
                          >
                            {chip}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {error && (
            <p className="mt-5 rounded-xl bg-[#C86D51]/10 px-4 py-2.5 text-sm text-[#9F3D22]" role="alert">
              {error}
            </p>
          )}

          {/* Footer Navigation */}
          <div className="mt-8 flex items-center justify-between gap-3 border-t border-[#EFE8DF] pt-5">
            {step > 1 ? (
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  setError('');
                  setStep((prev) => (prev - 1) as 1 | 2 | 3 | 4 | 5 | 6);
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#DCD4CA] bg-white px-5 py-2.5 text-sm font-medium text-[#2A241E] transition-colors hover:bg-[#FAF7F2] disabled:opacity-60"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Back</span>
              </button>
            ) : (
              <span className="text-xs text-[#8C8277]">Takes about 2 minutes</span>
            )}

            {step < 6 ? (
              <button
                type="button"
                onClick={handleNext}
                className="inline-flex items-center gap-2 rounded-full bg-[#C86D51] px-6 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#B35A3F]"
              >
                <span>Next</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={saving}
                onClick={handleFinish}
                className="inline-flex items-center gap-2 rounded-full bg-[#4A6B4F] px-7 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#3C5840] disabled:opacity-60"
              >
                {saving ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Saving check-in…</span>
                  </>
                ) : (
                  <>
                    <Check className="h-4 w-4" />
                    <span>Complete &amp; Open Dashboard</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
