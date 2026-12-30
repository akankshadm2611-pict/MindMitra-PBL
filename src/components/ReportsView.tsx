import React, { useMemo, useState } from 'react';
import { BookOpen, Flame, Lightbulb, Moon, Smile, Sparkles } from 'lucide-react';
import {
  calculateStreak,
  getDynamicInsight,
  getGreetingForHour,
  getLocalDateKey,
  sleepHoursToNumber,
} from '../lib/surveyData';
import type { DailySurveyRecord } from '../types/survey';
import type { JournalEntryRecord } from '../types/journal';
import type { UserProfile } from '../types/user';

type ReportRange = 'week' | 'month' | '3months';

interface ReportsViewProps {
  profile: UserProfile;
  surveys: DailySurveyRecord[];
  journals: JournalEntryRecord[];
  onSelectDate: (dateKey: string) => void;
  onStartSurvey: () => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function buildSmoothAreaPath(coords: { x: number; y: number }[], baseY: number): {
  line: string;
  area: string;
} {
  if (coords.length === 0) return { line: '', area: '' };
  if (coords.length === 1) {
    return { line: '', area: '' };
  }
  let line = `M ${coords[0].x} ${coords[0].y}`;
  for (let i = 0; i < coords.length - 1; i += 1) {
    const p0 = coords[i];
    const p1 = coords[i + 1];
    const cx = (p0.x + p1.x) / 2;
    line += ` C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`;
  }
  const last = coords[coords.length - 1];
  const first = coords[0];
  const area = `${line} L ${last.x} ${baseY} L ${first.x} ${baseY} Z`;
  return { line, area };
}

function getHeatmapColor(score: number | null): string {
  if (score === null) return '#F1ECE4';
  if (score <= 3) return '#E8B4A6';
  if (score <= 5) return '#F1D4A9';
  if (score <= 7) return '#C5DEC0';
  return '#6EA174';
}

export function ReportsView({
  profile,
  surveys,
  journals,
  onSelectDate,
  onStartSurvey,
}: ReportsViewProps) {
  const [range, setRange] = useState<ReportRange>('week');
  const [hoveredBarIdx, setHoveredBarIdx] = useState<number | null>(null);
  const [hoveredDualIdx, setHoveredDualIdx] = useState<number | null>(null);
  const [hoveredHeatCell, setHoveredHeatCell] = useState<{
    dateKey: string;
    mood: number | null;
    emotion?: string;
  } | null>(null);

  const firstName = profile.fullName.trim().split(/\s+/)[0] || profile.fullName;
  const greeting = getGreetingForHour().replace('!', '');
  const today = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }, []);
  const formattedToday = today.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'short',
    day: '2-digit',
  });

  const periodDays = range === 'week' ? 7 : range === 'month' ? 30 : 90;

  const surveyByDate = useMemo(() => {
    const map = new Map<string, DailySurveyRecord>();
    surveys.forEach((s) => map.set(s.dateKey, s));
    return map;
  }, [surveys]);

  const cutoffDateKey = useMemo(() => {
    const d = new Date(today);
    d.setDate(today.getDate() - (periodDays - 1));
    return getLocalDateKey(d);
  }, [today, periodDays]);

  const periodSurveys = useMemo(
    () =>
      surveys
        .filter((s) => s.dateKey >= cutoffDateKey)
        .sort((a, b) => a.dateKey.localeCompare(b.dateKey)),
    [surveys, cutoffDateKey],
  );

  const periodJournals = useMemo(
    () =>
      journals
        .filter((j) => j.dateKey >= cutoffDateKey)
        .sort((a, b) => b.dateKey.localeCompare(a.dateKey)),
    [journals, cutoffDateKey],
  );

  // --- Real averages (0..100 scale, null if no user input) ---
  const metrics = useMemo(() => {
    if (periodSurveys.length === 0) {
      return {
        mood100: null as number | null,
        energy100: null as number | null,
        stress100: null as number | null,
        composite: null as number | null,
        label: 'No data yet',
        avgSleepHours: null as number | null,
        calmPct: null as number | null,
      };
    }

    const avgMood =
      periodSurveys.reduce((sum, s) => sum + s.moodRating, 0) / periodSurveys.length;
    const avgEnergy =
      periodSurveys.reduce((sum, s) => sum + s.energyScore, 0) / periodSurveys.length;
    const avgStress =
      periodSurveys.reduce((sum, s) => sum + s.stressRating, 0) / periodSurveys.length;

    const sleepVals = periodSurveys
      .map((s) => sleepHoursToNumber(s.sleepHours))
      .filter((v): v is number => v !== null);
    const avgSleepHours =
      sleepVals.length > 0
        ? Math.round((sleepVals.reduce((a, b) => a + b, 0) / sleepVals.length) * 10) / 10
        : null;

    const mood100 = Math.round(avgMood * 10);
    const energy100 = Math.round(avgEnergy * 10);
    const stress100 = Math.round(avgStress * 10);
    const calmPct = Math.max(0, 100 - stress100);
    const composite = Math.round((mood100 + energy100 + calmPct) / 3);

    let label = 'Steady';
    if (composite >= 80) label = 'Flourishing';
    else if (composite >= 65) label = 'Balanced';
    else if (composite >= 45) label = 'Needs Care';
    else label = 'Stretched';

    return { mood100, energy100, stress100, composite, label, avgSleepHours, calmPct };
  }, [periodSurveys]);

  // --- Series points for Mood Trend Bar Chart & Stress vs Energy Dual Area Chart ---
  const seriesPoints = useMemo(() => {
    if (range === 'week') {
      const list: {
        label: string;
        dateKey: string;
        mood100: number | null;
        energy100: number | null;
        stress100: number | null;
      }[] = [];
      for (let i = 6; i >= 0; i -= 1) {
        const d = new Date(today);
        d.setDate(today.getDate() - i);
        const key = getLocalDateKey(d);
        const rec = surveyByDate.get(key);
        list.push({
          label: WEEKDAYS[d.getDay()],
          dateKey: key,
          mood100: rec ? rec.moodRating * 10 : null,
          energy100: rec ? rec.energyScore * 10 : null,
          stress100: rec ? rec.stressRating * 10 : null,
        });
      }
      return list;
    }

    const bucketSize = range === 'month' ? 5 : 15;
    const bucketCount = 6;
    const list: {
      label: string;
      dateKey: string;
      mood100: number | null;
      energy100: number | null;
      stress100: number | null;
    }[] = [];
    for (let b = bucketCount - 1; b >= 0; b -= 1) {
      const end = new Date(today);
      end.setDate(today.getDate() - b * bucketSize);
      const start = new Date(end);
      start.setDate(end.getDate() - (bucketSize - 1));
      const matches: DailySurveyRecord[] = [];
      for (let off = 0; off < bucketSize; off += 1) {
        const cur = new Date(start);
        cur.setDate(start.getDate() + off);
        const rec = surveyByDate.get(getLocalDateKey(cur));
        if (rec) matches.push(rec);
      }
      const avg = (fn: (s: DailySurveyRecord) => number) =>
        matches.length > 0
          ? Math.round((matches.reduce((sum, s) => sum + fn(s), 0) / matches.length) * 10)
          : null;
      list.push({
        label: `${MONTHS[end.getMonth()]} ${end.getDate()}`,
        dateKey: getLocalDateKey(end),
        mood100: avg((s) => s.moodRating),
        energy100: avg((s) => s.energyScore),
        stress100: avg((s) => s.stressRating),
      });
    }
    return list;
  }, [range, today, surveyByDate]);

  // --- Heatmap: Last 12 weeks (84 days, aligned to Sunday columns) ---
  const heatmapWeeks = useMemo(() => {
    const weeks: { dateKey: string; mood: number | null; emotion?: string; isFuture: boolean }[][] =
      [];
    const end = new Date(today);
    const start = new Date(end);
    start.setDate(end.getDate() - 83);
    // Align start backward to Sunday
    start.setDate(start.getDate() - start.getDay());

    const cursor = new Date(start);
    while (cursor <= end || cursor.getDay() !== 0) {
      const col: { dateKey: string; mood: number | null; emotion?: string; isFuture: boolean }[] =
        [];
      for (let d = 0; d < 7; d += 1) {
        const key = getLocalDateKey(cursor);
        const isFuture = cursor > end;
        const rec = isFuture ? undefined : surveyByDate.get(key);
        col.push({
          dateKey: key,
          mood: rec ? rec.moodRating : null,
          emotion: rec?.moodEmotion,
          isFuture,
        });
        cursor.setDate(cursor.getDate() + 1);
      }
      weeks.push(col);
      if (weeks.length > 14) break;
    }
    return weeks;
  }, [today, surveyByDate]);

  // --- Top Stress Contributors & Mood Distribution (from real inputs only) ---
  const stressBreakdown = useMemo(() => {
    const counts = new Map<string, number>();
    periodSurveys.forEach((s) => {
      s.stressFactors.forEach((factor) => {
        if (factor === 'No particular reason') return;
        counts.set(factor, (counts.get(factor) || 0) + 1);
      });
    });
    const list = Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
    const max = list[0]?.count || 1;
    return list.map((item) => ({ ...item, pct: Math.round((item.count / max) * 100) }));
  }, [periodSurveys]);

  const moodDistribution = useMemo(() => {
    const counts = new Map<string, number>();
    periodSurveys.forEach((s) => {
      counts.set(s.moodEmotion, (counts.get(s.moodEmotion) || 0) + 1);
    });
    const total = periodSurveys.length || 1;
    return Array.from(counts.entries())
      .map(([emotion, count]) => ({
        emotion,
        count,
        pct: Math.round((count / total) * 100),
      }))
      .sort((a, b) => b.count - a.count);
  }, [periodSurveys]);

  // --- Real User Reflections (Q10 text + journal snippets) ---
  const recentReflections = useMemo(() => {
    const items: { id: string; dateKey: string; source: 'Check-in' | 'Journal'; badge: string; text: string }[] = [];
    periodSurveys.forEach((s) => {
      if (s.reflectionText?.trim()) {
        items.push({
          id: `sr_${s.dateKey}`,
          dateKey: s.dateKey,
          source: 'Check-in',
          badge: s.moodEmotion,
          text: s.reflectionText.trim(),
        });
      }
    });
    periodJournals.forEach((j) => {
      if (j.plainPreview?.trim()) {
        items.push({
          id: `jr_${j.entryId}`,
          dateKey: j.dateKey,
          source: 'Journal',
          badge: `${j.moodEmoji} ${j.moodLabel}`,
          text: j.plainPreview.trim(),
        });
      }
    });
    return items.sort((a, b) => b.dateKey.localeCompare(a.dateKey)).slice(0, 5);
  }, [periodSurveys, periodJournals]);

  const latestSurvey = periodSurveys[periodSurveys.length - 1] || surveys[surveys.length - 1] || null;
  const insight = getDynamicInsight(latestSurvey, profile);
  const streak = useMemo(() => calculateStreak(new Set(surveys.map((s) => s.dateKey))), [surveys]);

  // Radial ring math
  const ringData = [
    { label: 'Mood', val: metrics.mood100, color: '#9E6196', r: 72 },
    { label: 'Energy', val: metrics.energy100, color: '#F0AE77', r: 58 },
    { label: 'Stress', val: metrics.stress100, color: '#E6837A', r: 44 },
  ];

  // Dual area chart geometry
  const dualW = 540;
  const dualH = 220;
  const padL = 32;
  const padR = 16;
  const padT = 18;
  const padB = 30;
  const innerW = dualW - padL - padR;
  const innerH = dualH - padT - padB;
  const getDualX = (idx: number) =>
    seriesPoints.length > 1 ? padL + (idx / (seriesPoints.length - 1)) * innerW : padL + innerW / 2;
  const getDualY = (val: number) => padT + (1 - val / 100) * innerH;

  const energyCoords = seriesPoints
    .map((p, idx) => (p.energy100 === null ? null : { x: getDualX(idx), y: getDualY(p.energy100), idx, val: p.energy100 }))
    .filter((c): c is { x: number; y: number; idx: number; val: number } => c !== null);
  const stressCoords = seriesPoints
    .map((p, idx) => (p.stress100 === null ? null : { x: getDualX(idx), y: getDualY(p.stress100), idx, val: p.stress100 }))
    .filter((c): c is { x: number; y: number; idx: number; val: number } => c !== null);

  const energyPath = buildSmoothAreaPath(energyCoords, dualH - padB);
  const stressPath = buildSmoothAreaPath(stressCoords, dualH - padB);

  const activeBarIndex =
    hoveredBarIdx !== null
      ? hoveredBarIdx
      : [...seriesPoints].reverse().findIndex((p) => p.mood100 !== null) >= 0
        ? seriesPoints.length -
          1 -
          [...seriesPoints].reverse().findIndex((p) => p.mood100 !== null)
        : null;

  const consistencyPct = Math.min(100, Math.round((periodSurveys.length / periodDays) * 100));
  const sleepPct =
    metrics.avgSleepHours !== null ? Math.min(100, Math.round((metrics.avgSleepHours / 8) * 100)) : 0;

  return (
    <main className="flex-1 bg-[#F7F3EC] px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[1320px] space-y-5">
        {/* Top Greeting Header matching reference */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-serif text-2xl font-medium text-[#1E1B18] sm:text-3xl">
              {greeting}, {firstName}
            </h1>
            <p className="mt-0.5 text-sm text-[#665E55]">
              Your wellness report built solely from your daily check-ins and journal entries
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs font-medium text-[#736A60]">{formattedToday}</span>
            <div className="flex items-center rounded-full border border-[#E2D9CE] bg-white p-0.5 text-xs font-medium shadow-sm">
              {(
                [
                  { id: 'week', label: 'Week' },
                  { id: 'month', label: 'Month' },
                  { id: '3months', label: '3 Months' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRange(tab.id)}
                  className={`rounded-full px-3 py-1 transition-colors ${
                    range === tab.id
                      ? 'bg-[#2E5035] text-white'
                      : 'text-[#574F46] hover:text-[#1E1B18]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Empty prompt strip when no surveys exist in selected range */}
        {periodSurveys.length === 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5DDD2] bg-white px-5 py-4 shadow-sm">
            <div>
              <p className="text-sm font-semibold text-[#1E1B18]">
                No check-in data recorded in this period yet
              </p>
              <p className="text-xs text-[#665E55]">
                Every chart, ring, and heatmap below updates automatically from your own inputs—no
                sample values are shown.
              </p>
            </div>
            <button
              type="button"
              onClick={onStartSurvey}
              className="rounded-full bg-[#C86D51] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#B35A3F]"
            >
              Take Today&apos;s Survey
            </button>
          </div>
        )}

        {/* ROW 1: Mood Check-In Rings | Your Mood Trend Bars | Wellness Summary Bars */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Mood Check-In Concentric Radial Rings */}
          <section className="flex flex-col rounded-2xl border border-[#EDE6DB] bg-white p-5 shadow-[0_6px_22px_rgba(30,27,24,0.04)] lg:col-span-3">
            <h2 className="text-base font-semibold text-[#1E1B18]">Mood Check-In</h2>

            <div className="relative mx-auto my-4 flex h-[176px] w-[176px] items-center justify-center">
              <svg viewBox="0 0 180 180" className="h-full w-full -rotate-90">
                {ringData.map((ring) => {
                  const circ = 2 * Math.PI * ring.r;
                  const pct = ring.val !== null ? Math.max(0, Math.min(100, ring.val)) : 0;
                  const dash = (pct / 100) * circ;
                  return (
                    <g key={ring.label}>
                      <circle
                        cx="90"
                        cy="90"
                        r={ring.r}
                        fill="none"
                        stroke="#F1ECE6"
                        strokeWidth="8.5"
                      />
                      {pct > 0 && (
                        <circle
                          cx="90"
                          cy="90"
                          r={ring.r}
                          fill="none"
                          stroke={ring.color}
                          strokeWidth="8.5"
                          strokeLinecap="round"
                          strokeDasharray={`${dash} ${circ}`}
                        />
                      )}
                    </g>
                  );
                })}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-3xl font-bold text-[#1E1B18] tabular-nums">
                  {metrics.composite !== null ? metrics.composite : '—'}
                </span>
                <span className="text-xs font-medium text-[#736A60]">
                  {metrics.composite !== null ? `"${metrics.label}"` : 'No data'}
                </span>
              </div>
            </div>

            <div className="mt-auto flex flex-wrap items-center justify-center gap-3 text-xs text-[#574F46]">
              {ringData.map((r) => (
                <span key={r.label} className="inline-flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: r.color }}
                  />
                  <span>
                    {r.label}
                    {r.val !== null ? ` ${r.val}` : ''}
                  </span>
                </span>
              ))}
            </div>
          </section>

          {/* Your Mood Trend Vertical Bar Chart */}
          <section className="flex flex-col rounded-2xl border border-[#EDE6DB] bg-white p-5 shadow-[0_6px_22px_rgba(30,27,24,0.04)] lg:col-span-6">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[#1E1B18]">Your Mood Trend</h2>
              {activeBarIndex !== null && seriesPoints[activeBarIndex]?.mood100 !== null && (
                <span className="rounded-lg border border-[#EFE8DE] bg-[#FAF7F2] px-2.5 py-1 text-[11px] font-medium text-[#1E1B18] tabular-nums">
                  Mood Score: {seriesPoints[activeBarIndex].mood100}/100
                </span>
              )}
            </div>

            <div className="relative flex h-[200px] flex-1 items-end gap-2 pt-4">
              {/* Subtle horizontal 0..100 guide lines */}
              {[0, 25, 50, 75, 100].map((tick) => (
                <div
                  key={tick}
                  style={{ bottom: `${tick * 0.8 + 18}%` }}
                  className="pointer-events-none absolute inset-x-0 flex items-center gap-2"
                >
                  <span className="w-7 text-right text-[10px] tabular-nums text-[#9A9086]">
                    {tick}
                  </span>
                  <div className="h-px flex-1 border-t border-dashed border-[#EFE8DE]" />
                </div>
              ))}

              <div className="relative z-10 ml-9 flex h-full flex-1 items-end justify-around gap-2 pb-6">
                {seriesPoints.map((pt, idx) => {
                  const hasVal = pt.mood100 !== null;
                  const heightPct = hasVal ? Math.max(8, (pt.mood100 as number) * 0.82) : 0;
                  const isActive = idx === activeBarIndex && hasVal;
                  return (
                    <button
                      key={pt.dateKey}
                      type="button"
                      onMouseEnter={() => setHoveredBarIdx(idx)}
                      onMouseLeave={() => setHoveredBarIdx(null)}
                      onClick={() => onSelectDate(pt.dateKey)}
                      title={
                        hasVal
                          ? `${pt.label}: Mood ${pt.mood100}/100 (click to view report)`
                          : `${pt.label}: No entry`
                      }
                      className="flex h-full flex-1 flex-col items-center justify-end focus:outline-none"
                    >
                      {hasVal ? (
                        <div
                          className="w-full max-w-[26px] rounded-t-full transition-all duration-200"
                          style={{
                            height: `${heightPct}%`,
                            background: isActive
                              ? 'linear-gradient(to bottom, #A8649C 0%, #D9B0D3 100%)'
                              : 'linear-gradient(to bottom, #F4CAE9 0%, #FBF4F9 100%)',
                          }}
                        />
                      ) : (
                        <div className="h-1 w-full max-w-[22px] rounded-full bg-[#EFEAE3]" />
                      )}
                      <span
                        className={`mt-2 text-[11px] ${
                          isActive ? 'font-semibold text-[#1E1B18]' : 'text-[#7A7168]'
                        }`}
                      >
                        {pt.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Wellness Habits / Summary Bars (100% user-input driven) */}
          <section className="flex flex-col rounded-2xl border border-[#EDE6DB] bg-white p-5 shadow-[0_6px_22px_rgba(30,27,24,0.04)] lg:col-span-3">
            <h2 className="text-base font-semibold text-[#1E1B18]">Wellness Summary</h2>

            <div className="mt-4 flex flex-1 flex-col justify-between gap-4">
              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#2A241E]">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#F3E5F2] text-[#9E6196]">
                      <Flame className="h-3.5 w-3.5" />
                    </span>
                    Check-ins
                  </span>
                  <span className="font-medium tabular-nums text-[#665E55]">
                    {periodSurveys.length}/{periodDays} days
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#F3EFEA]">
                  <div
                    className="h-full rounded-full bg-[#9E6196] transition-all"
                    style={{ width: `${consistencyPct}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#2A241E]">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#FCF0E3] text-[#D88C4C]">
                      <Moon className="h-3.5 w-3.5" />
                    </span>
                    Avg Sleep
                  </span>
                  <span className="font-medium tabular-nums text-[#665E55]">
                    {metrics.avgSleepHours !== null ? `${metrics.avgSleepHours}h / 8h` : '—'}
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#F3EFEA]">
                  <div
                    className="h-full rounded-full bg-[#F0AE77] transition-all"
                    style={{ width: `${sleepPct}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#2A241E]">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#FCEAEA] text-[#DE7870]">
                      <Smile className="h-3.5 w-3.5" />
                    </span>
                    Calmness
                  </span>
                  <span className="font-medium tabular-nums text-[#665E55]">
                    {metrics.calmPct !== null ? `${metrics.calmPct}%` : '—'}
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#F3EFEA]">
                  <div
                    className="h-full rounded-full bg-[#E6837A] transition-all"
                    style={{ width: `${metrics.calmPct ?? 0}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#2A241E]">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#E6F0E3] text-[#4B7A50]">
                      <BookOpen className="h-3.5 w-3.5" />
                    </span>
                    Journal Pages
                  </span>
                  <span className="font-medium tabular-nums text-[#665E55]">
                    {periodJournals.length} {periodJournals.length === 1 ? 'entry' : 'entries'}
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#F3EFEA]">
                  <div
                    className="h-full rounded-full bg-[#6EA174] transition-all"
                    style={{ width: `${Math.min(100, Math.round((periodJournals.length / periodDays) * 100))}%` }}
                  />
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* ROW 2: Stress vs Energy Dual Area Chart | Recent User Reflections */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Stress vs Energy Dual Area Chart */}
          <section className="rounded-2xl border border-[#EDE6DB] bg-white p-5 shadow-[0_6px_22px_rgba(30,27,24,0.04)] lg:col-span-8">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[#1E1B18]">Stress vs Energy</h2>
              <div className="flex items-center gap-4 text-xs text-[#574F46]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#F0AE77]" />
                  Energy
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#E6837A]" />
                  Stress
                </span>
              </div>
            </div>

            <div className="relative w-full">
              <svg viewBox={`0 0 ${dualW} ${dualH}`} className="h-auto w-full select-none overflow-visible">
                <defs>
                  <linearGradient id="energyFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#F0AE77" stopOpacity="0.32" />
                    <stop offset="100%" stopColor="#F0AE77" stopOpacity="0.02" />
                  </linearGradient>
                  <linearGradient id="stressFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#E6837A" stopOpacity="0.32" />
                    <stop offset="100%" stopColor="#E6837A" stopOpacity="0.02" />
                  </linearGradient>
                </defs>

                {[0, 25, 50, 75, 100].map((tick) => {
                  const y = getDualY(tick);
                  return (
                    <g key={tick}>
                      <line
                        x1={padL}
                        y1={y}
                        x2={dualW - padR}
                        y2={y}
                        stroke="#F0EAE1"
                        strokeWidth="1"
                      />
                      <text
                        x={padL - 8}
                        y={y + 3.5}
                        textAnchor="end"
                        className="fill-[#8F867D] text-[10px] tabular-nums"
                      >
                        {tick}
                      </text>
                    </g>
                  );
                })}

                {energyPath.area && <path d={energyPath.area} fill="url(#energyFill)" />}
                {stressPath.area && <path d={stressPath.area} fill="url(#stressFill)" />}
                {energyPath.line && (
                  <path d={energyPath.line} fill="none" stroke="#F0AE77" strokeWidth="2.2" />
                )}
                {stressPath.line && (
                  <path d={stressPath.line} fill="none" stroke="#E6837A" strokeWidth="2.2" />
                )}

                {energyCoords.map((pt) => (
                  <circle
                    key={`e-${pt.idx}`}
                    cx={pt.x}
                    cy={pt.y}
                    r={hoveredDualIdx === pt.idx ? 5 : 3.2}
                    fill="#F0AE77"
                    stroke="#FFFFFF"
                    strokeWidth="1.5"
                  />
                ))}
                {stressCoords.map((pt) => (
                  <circle
                    key={`s-${pt.idx}`}
                    cx={pt.x}
                    cy={pt.y}
                    r={hoveredDualIdx === pt.idx ? 5 : 3.2}
                    fill="#E6837A"
                    stroke="#FFFFFF"
                    strokeWidth="1.5"
                  />
                ))}

                {seriesPoints.map((pt, idx) => {
                  const x = getDualX(idx);
                  const colW = seriesPoints.length > 1 ? innerW / (seriesPoints.length - 1) : innerW;
                  return (
                    <g key={pt.dateKey}>
                      {hoveredDualIdx === idx && (
                        <line
                          x1={x}
                          y1={padT}
                          x2={x}
                          y2={dualH - padB}
                          stroke="#D0C7BC"
                          strokeDasharray="4 4"
                        />
                      )}
                      <text
                        x={x}
                        y={dualH - 10}
                        textAnchor="middle"
                        className={`text-[10px] ${
                          hoveredDualIdx === idx ? 'fill-[#1E1B18] font-semibold' : 'fill-[#7A7168]'
                        }`}
                      >
                        {pt.label}
                      </text>
                      <rect
                        x={Math.max(padL - 8, x - colW / 2)}
                        y={padT}
                        width={colW}
                        height={innerH}
                        fill="transparent"
                        onMouseEnter={() => setHoveredDualIdx(idx)}
                        onMouseLeave={() => setHoveredDualIdx(null)}
                      />
                    </g>
                  );
                })}
              </svg>

              {hoveredDualIdx !== null &&
                seriesPoints[hoveredDualIdx] &&
                seriesPoints[hoveredDualIdx].energy100 !== null && (
                  <div className="pointer-events-none absolute left-1/2 top-1 -translate-x-1/2 rounded-xl border border-[#EAE2D6] bg-white/95 px-3 py-1.5 text-[11px] shadow-md tabular-nums">
                    <span className="mr-3 font-medium text-[#C57335]">
                      ● Energy: {seriesPoints[hoveredDualIdx].energy100}/100
                    </span>
                    <span className="font-medium text-[#C85950]">
                      ● Stress: {seriesPoints[hoveredDualIdx].stress100}/100
                    </span>
                  </div>
                )}

              {energyCoords.length === 0 && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center pb-5 text-xs text-[#736A60]">
                  Complete check-ins to compare stress and energy over time.
                </div>
              )}
            </div>
          </section>

          {/* Recent Real Reflections Panel (Strictly User's Own Check-In & Journal Entries) */}
          <section className="flex flex-col rounded-2xl border border-[#EDE6DB] bg-white p-5 shadow-[0_6px_22px_rgba(30,27,24,0.04)] lg:col-span-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-1.5 text-base font-semibold text-[#1E1B18]">
                <Sparkles className="h-4 w-4 text-[#9E6196]" />
                <span>Your Reflections</span>
              </h2>
              <span className="text-[11px] font-medium text-[#736A60] tabular-nums">
                🔥 {streak}d streak
              </span>
            </div>

            {recentReflections.length === 0 ? (
              <div className="mt-4 flex flex-1 items-center justify-center rounded-xl border border-dashed border-[#DFD6CB] bg-[#FAF7F2] p-5 text-center text-xs text-[#736A60]">
                Your written check-in reflections and journal snippets will appear here.
              </div>
            ) : (
              <div className="mt-3 flex-1 space-y-2.5 overflow-y-auto pr-0.5">
                {recentReflections.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => item.source === 'Check-in' && onSelectDate(item.dateKey)}
                    className="w-full rounded-xl border border-[#EFE8DE] bg-[#FAF7F2] p-3 text-left transition-colors hover:border-[#C86D51]/50 hover:bg-[#FFFDF9]"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-semibold text-[#5C4366]">
                        {item.source} · {item.badge}
                      </span>
                      <span className="tabular-nums text-[#8A8075]">{item.dateKey}</span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#3F3933]">
                      {item.text}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* ROW 3: Activity Heatmap | Stress Contributors & Mood Breakdown */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Mood Activity Heatmap */}
          <section className="rounded-2xl border border-[#EDE6DB] bg-white p-5 shadow-[0_6px_22px_rgba(30,27,24,0.04)] lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-[#1E1B18]">Activity Heatmap</h2>
                <p className="text-xs text-[#736A60]">
                  Last 12 weeks colored by your check-in mood rating. Click any square for its report.
                </p>
              </div>
              <div className="flex items-center gap-1.5 text-[10px] text-[#7A7168]">
                <span>Low</span>
                {['#E8B4A6', '#F1D4A9', '#C5DEC0', '#6EA174'].map((c) => (
                  <span
                    key={c}
                    className="h-3 w-3 rounded-[3px]"
                    style={{ backgroundColor: c }}
                  />
                ))}
                <span>High</span>
              </div>
            </div>

            <div className="mt-4 overflow-x-auto pb-1">
              <div className="inline-flex gap-1.5">
                {heatmapWeeks.map((week, wIdx) => (
                  <div key={`w-${wIdx}`} className="flex flex-col gap-1.5">
                    {week.map((cell) =>
                      cell.isFuture ? (
                        <div key={cell.dateKey} className="h-4 w-4 rounded-[4px] bg-transparent" />
                      ) : (
                        <button
                          key={cell.dateKey}
                          type="button"
                          onMouseEnter={() => setHoveredHeatCell(cell)}
                          onMouseLeave={() => setHoveredHeatCell(null)}
                          onClick={() => onSelectDate(cell.dateKey)}
                          title={
                            cell.mood !== null
                              ? `${cell.dateKey}: ${cell.emotion} (${cell.mood}/10)`
                              : `${cell.dateKey}: No check-in`
                          }
                          className="h-4 w-4 rounded-[4px] transition-transform hover:scale-125 focus-visible:outline-2 focus-visible:outline-[#C86D51]"
                          style={{ backgroundColor: getHeatmapColor(cell.mood) }}
                        />
                      ),
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-2 min-h-[18px] text-xs text-[#665E55]">
              {hoveredHeatCell ? (
                hoveredHeatCell.mood !== null ? (
                  <span>
                    <strong className="text-[#1E1B18]">{hoveredHeatCell.dateKey}</strong> —{' '}
                    {hoveredHeatCell.emotion} ({hoveredHeatCell.mood}/10)
                  </span>
                ) : (
                  <span>
                    <strong className="text-[#1E1B18]">{hoveredHeatCell.dateKey}</strong> — No
                    check-in recorded
                  </span>
                )
              ) : (
                <span>{surveys.length} total check-ins logged</span>
              )}
            </div>
          </section>

          {/* Stress Contributors & Mood Distribution */}
          <section className="grid grid-cols-1 gap-5 rounded-2xl border border-[#EDE6DB] bg-white p-5 shadow-[0_6px_22px_rgba(30,27,24,0.04)] sm:grid-cols-2 lg:col-span-5">
            <div>
              <h3 className="text-sm font-semibold text-[#1E1B18]">Top Stress Factors</h3>
              {stressBreakdown.length === 0 ? (
                <p className="mt-3 text-xs text-[#7A7168]">
                  No stress contributors logged in this period.
                </p>
              ) : (
                <div className="mt-3 space-y-2.5">
                  {stressBreakdown.map((item) => (
                    <div key={item.name}>
                      <div className="flex justify-between text-[11px] text-[#3F3933]">
                        <span className="truncate pr-2">{item.name}</span>
                        <span className="shrink-0 tabular-nums text-[#7A7168]">
                          {item.count}×
                        </span>
                      </div>
                      <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-[#F3EFEA]">
                        <div
                          className="h-full rounded-full bg-[#E6837A]"
                          style={{ width: `${item.pct}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h3 className="text-sm font-semibold text-[#1E1B18]">Mood Distribution</h3>
              {moodDistribution.length === 0 ? (
                <p className="mt-3 text-xs text-[#7A7168]">
                  No moods recorded in this period.
                </p>
              ) : (
                <div className="mt-3 space-y-2.5">
                  {moodDistribution.map((item) => (
                    <div key={item.emotion}>
                      <div className="flex justify-between text-[11px] text-[#3F3933]">
                        <span className="truncate pr-2">{item.emotion}</span>
                        <span className="shrink-0 tabular-nums text-[#7A7168]">
                          {item.pct}%
                        </span>
                      </div>
                      <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-[#F3EFEA]">
                        <div
                          className="h-full rounded-full bg-[#9E6196]"
                          style={{ width: `${item.pct}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>

        {/* BOTTOM CARD: Wellness Insight (strictly derived from real inputs + history) */}
        <section className="rounded-2xl border border-[#EDE6DB] bg-white p-5 shadow-[0_6px_22px_rgba(30,27,24,0.04)]">
          <div className="flex items-start gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#EDF3EB] text-[#4E684F]">
              <Lightbulb className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-[#1E1B18]">Wellness Insight</h2>
              <p className="mt-0.5 text-sm font-medium text-[#2F3E31]">{insight.headline}</p>
              <p className="mt-0.5 text-xs leading-relaxed text-[#574F46]">{insight.body}</p>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
