import React, { useEffect } from 'react';
import { ArrowRight, CalendarDays, CheckCircle2, Clock, X } from 'lucide-react';
import {
  analyzeSurveyWithHistory,
  energyToShortLabel,
  formatDateKeyLong,
  getFollowUpQuestions,
  getLocalDateKey,
  sleepHoursToDisplay,
} from '../lib/surveyData';
import type { DailySurveyRecord } from '../types/survey';
import type { UserProfile } from '../types/user';

interface DailyReportModalProps {
  dateKey: string | null;
  survey: DailySurveyRecord | null;
  profile: UserProfile;
  onClose: () => void;
  onStartTodaySurvey: () => void;
}

export function DailyReportModal({
  dateKey,
  survey,
  profile,
  onClose,
  onStartTodaySurvey,
}: DailyReportModalProps) {
  useEffect(() => {
    if (!dateKey) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [dateKey, onClose]);

  if (!dateKey) return null;

  const isToday = dateKey === getLocalDateKey();
  const formattedDate = formatDateKeyLong(dateKey);
  const analysis = survey ? analyzeSurveyWithHistory(survey, profile) : null;
  const followUpDefs = survey ? getFollowUpQuestions(survey.moodEmotion).questions : [];

  const formatDuration = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#2C251E]/35 px-4 py-6 backdrop-blur-[3px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="daily-report-title"
      onClick={onClose}
    >
      <div
        className="relative max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-white/65 bg-[#F8F3EC]/94 p-6 shadow-[0_24px_60px_rgba(30,27,24,0.22)] backdrop-blur-xl sm:p-7"
        onClick={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close daily report"
          className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full text-[#5C544C] hover:bg-white/70 hover:text-[#1E1B18]"
        >
          <X className="h-5 w-5" />
        </button>

        {/* Header */}
        <div className="pr-8">
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6A6157]">
            <CalendarDays className="h-3.5 w-3.5 text-[#C86D51]" />
            <span>{isToday ? 'Today · Daily Report' : 'Daily Wellness Report'}</span>
          </div>
          <h2 id="daily-report-title" className="mt-1 font-serif text-2xl font-medium text-[#1E1B18]">
            {formattedDate}
          </h2>
          {survey ? (
            <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-medium text-[#3F6B43]">
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Check-in completed</span>
            </p>
          ) : (
            <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-medium text-[#7B7167]">
              <Clock className="h-3.5 w-3.5" />
              <span>No check-in recorded</span>
            </p>
          )}
        </div>

        {/* Empty State */}
        {!survey && (
          <div className="mt-6 rounded-2xl border border-[#DFD6CB] bg-white/70 p-6 text-center">
            <p className="font-serif text-lg text-[#1E1B18]">
              No check-in was recorded on this date.
            </p>
            <p className="mt-1.5 text-sm text-[#665E55]">
              {isToday
                ? 'Take two quiet minutes to record how you are feeling today and see your personalized report.'
                : 'Select another highlighted date on the calendar to review its saved report.'}
            </p>
            {isToday && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onStartTodaySurvey();
                }}
                className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#C86D51] px-6 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#B35A3F]"
              >
                <span>Complete today&apos;s survey</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            )}
          </div>
        )}

        {/* Full Saved Daily Report */}
        {survey && analysis && (
          <div className="mt-5 space-y-4">
            {/* 4 Key Metrics Grid */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="min-w-0 rounded-xl border border-[#DAE6D7] bg-[#E8F1E5] p-3.5">
                <p className="text-[11px] font-medium text-[#4F5D50]">Mood</p>
                <p className="mt-0.5 text-lg font-bold text-[#1E1B18] tabular-nums">
                  {survey.moodRating} / 10
                </p>
                <p className="mt-0.5 truncate text-[11px] text-[#466E4C]">{survey.moodEmotion}</p>
              </div>
              <div className="min-w-0 rounded-xl border border-[#F2DFCE] bg-[#FAEBDE] p-3.5">
                <p className="text-[11px] font-medium text-[#6B5A4D]">Energy</p>
                <p className="mt-0.5 truncate text-lg font-bold text-[#1E1B18]">
                  {energyToShortLabel(survey.energyLevel)}
                </p>
                <p className="mt-0.5 truncate text-[11px] text-[#8C5B35]">
                  {survey.motivationLevel}
                </p>
              </div>
              <div className="min-w-0 rounded-xl border border-[#E2D9F0] bg-[#EFE9F7] p-3.5">
                <p className="text-[11px] font-medium text-[#5A5068]">Stress</p>
                <p className="mt-0.5 text-lg font-bold text-[#1E1B18] tabular-nums">
                  {survey.stressRating} / 10
                </p>
                <p className="mt-0.5 truncate text-[11px] text-[#685094]">
                  {survey.overwhelmLevel}
                </p>
              </div>
              <div className="min-w-0 rounded-xl border border-[#D4E3F2] bg-[#E6F0FA] p-3.5">
                <p className="text-[11px] font-medium text-[#4A5A6B]">Sleep</p>
                <p className="mt-0.5 text-lg font-bold text-[#1E1B18] tabular-nums">
                  {sleepHoursToDisplay(survey.sleepHours)}
                </p>
                <p className="mt-0.5 truncate text-[11px] text-[#3D6591]">
                  {survey.sleepQuality}
                </p>
              </div>
            </div>

            {/* Personalized Analysis (combining check-in + mental wellness history) */}
            <section className="rounded-xl border border-[#DCE5D7] bg-[#E9F0E3] p-4">
              <h3 className="text-sm font-semibold text-[#1E2E1F]">Personalized Analysis</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[#2F3F31]">{analysis.summary}</p>
              {analysis.historyContextNote && (
                <p className="mt-2 rounded-lg bg-white/55 px-3 py-2 text-xs leading-relaxed text-[#384A3A]">
                  {analysis.historyContextNote}
                </p>
              )}
              <p className="mt-2 text-xs font-medium text-[#435B45]">
                Suggestion: {analysis.careSuggestion}
              </p>
              {analysis.hasPersonalOrFamilyHistory && (
                <p className="mt-1.5 text-[11px] text-[#5D6E5E]">
                  Reflective wellness support only—not a medical diagnosis.
                </p>
              )}
            </section>

            {/* Stress Factors */}
            <section className="rounded-xl border border-[#DFD6CB] bg-white/70 p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-[#736A60]">
                Stress Contributors
              </h3>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {survey.stressFactors.map((factor) => (
                  <span
                    key={factor}
                    className="rounded-full border border-[#DFD6EC] bg-[#F2ECF8] px-3 py-1 text-xs font-medium text-[#543E78]"
                  >
                    {factor}
                  </span>
                ))}
              </div>
              {survey.stressOtherNote && (
                <p className="mt-2 text-xs text-[#574F46]">Note: {survey.stressOtherNote}</p>
              )}
            </section>

            {/* Reflection (Q10) */}
            {(survey.reflectionText ||
              survey.videoDurationSec ||
              survey.audioDurationSec ||
              (survey.reflectionMode !== 'text' && survey.mediaDurationSec)) && (
              <section className="rounded-xl border border-[#DFD6CB] bg-white/70 p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-[#736A60]">
                  Your Reflection
                </h3>
                {survey.reflectionText && (
                  <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-[#2A241E]">
                    {survey.reflectionText}
                  </p>
                )}
                <div className="mt-2 flex flex-wrap gap-3 text-xs text-[#665E55]">
                  {survey.videoDurationSec ? (
                    <span>
                      Video recorded:{' '}
                      <span className="font-medium tabular-nums">
                        {formatDuration(survey.videoDurationSec)}
                      </span>
                    </span>
                  ) : null}
                  {survey.audioDurationSec ? (
                    <span>
                      Audio recorded:{' '}
                      <span className="font-medium tabular-nums">
                        {formatDuration(survey.audioDurationSec)}
                      </span>
                    </span>
                  ) : null}
                  {!survey.videoDurationSec &&
                  !survey.audioDurationSec &&
                  survey.reflectionMode !== 'text' &&
                  survey.mediaDurationSec ? (
                    <span>
                      Recorded {survey.reflectionMode}:{' '}
                      <span className="font-medium tabular-nums">
                        {formatDuration(survey.mediaDurationSec)}
                      </span>
                    </span>
                  ) : null}
                </div>
              </section>
            )}

            {/* Dynamic Follow-up Answers */}
            {survey.followUpAnswers && Object.keys(survey.followUpAnswers).length > 0 && (
              <section className="rounded-xl border border-[#DFD6CB] bg-white/70 p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-[#736A60]">
                  Follow-up Reflections
                </h3>
                <dl className="mt-2 space-y-2.5 text-sm">
                  {Object.entries(survey.followUpAnswers).map(([key, value]) => {
                    const def = followUpDefs.find((q) => q.id === key);
                    return (
                      <div key={key}>
                        <dt className="text-xs font-medium text-[#6A6157]">
                          {def ? def.prompt : key.replace(/_/g, ' ')}
                        </dt>
                        <dd className="mt-0.5 text-[#1E1B18]">{value}</dd>
                      </div>
                    );
                  })}
                </dl>
              </section>
            )}

            {/* Root Cause Summary */}
            {survey.rootCauseSummary && (
              <div className="rounded-xl border border-[#F0DCC9] bg-[#F8EBDD] px-4 py-3 text-xs text-[#5B412D]">
                <span className="font-semibold">Key focus noted: </span>
                {survey.rootCauseSummary}
              </div>
            )}

            {isToday && (
              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onStartTodaySurvey();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#D8CFC3] bg-white px-4 py-2 text-xs font-medium text-[#2A241E] transition-colors hover:border-[#C86D51] hover:text-[#C86D51]"
                >
                  <span>Update today&apos;s check-in</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
