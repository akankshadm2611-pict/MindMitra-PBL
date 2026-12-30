import React, { useMemo, useState } from 'react';
import type { DailySurveyRecord } from '../types/survey';

export type ChartRange = 'week' | 'month' | '3months';

interface WellnessChartProps {
  surveys: DailySurveyRecord[];
  range: ChartRange;
}

interface ChartPoint {
  label: string;
  dateKey: string;
  mood: number | null;
  stress: number | null;
  energy: number | null;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function toLocalKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function buildSmoothPath(coords: { x: number; y: number }[]): string {
  if (coords.length === 0) return '';
  if (coords.length === 1) return '';
  let d = `M ${coords[0].x} ${coords[0].y}`;
  for (let i = 0; i < coords.length - 1; i += 1) {
    const p0 = coords[i];
    const p1 = coords[i + 1];
    const cx = (p0.x + p1.x) / 2;
    d += ` C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`;
  }
  return d;
}

export function WellnessChart({ surveys, range }: WellnessChartProps) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const points = useMemo<ChartPoint[]>(() => {
    const byDate = new Map<string, DailySurveyRecord>();
    surveys.forEach((s) => byDate.set(s.dateKey, s));

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (range === 'week') {
      const list: ChartPoint[] = [];
      for (let i = 6; i >= 0; i -= 1) {
        const d = new Date(today);
        d.setDate(today.getDate() - i);
        const key = toLocalKey(d);
        const rec = byDate.get(key);
        list.push({
          label: WEEKDAYS[d.getDay()],
          dateKey: key,
          mood: rec ? rec.moodRating : null,
          stress: rec ? rec.stressRating : null,
          energy: rec ? rec.energyScore : null,
        });
      }
      return list;
    }

    if (range === 'month') {
      const list: ChartPoint[] = [];
      // 6 clean 5-day buckets covering last 30 days
      for (let b = 5; b >= 0; b -= 1) {
        const end = new Date(today);
        end.setDate(today.getDate() - b * 5);
        const start = new Date(end);
        start.setDate(end.getDate() - 4);
        const matches: DailySurveyRecord[] = [];
        for (let offset = 0; offset < 5; offset += 1) {
          const day = new Date(start);
          day.setDate(start.getDate() + offset);
          const rec = byDate.get(toLocalKey(day));
          if (rec) matches.push(rec);
        }
        const avg = (fn: (s: DailySurveyRecord) => number) =>
          matches.length
            ? Math.round((matches.reduce((sum, s) => sum + fn(s), 0) / matches.length) * 10) / 10
            : null;
        list.push({
          label: `${MONTHS[end.getMonth()]} ${end.getDate()}`,
          dateKey: toLocalKey(end),
          mood: avg((s) => s.moodRating),
          stress: avg((s) => s.stressRating),
          energy: avg((s) => s.energyScore),
        });
      }
      return list;
    }

    // 3 months: 6 bi-weekly buckets
    const list: ChartPoint[] = [];
    for (let b = 5; b >= 0; b -= 1) {
      const end = new Date(today);
      end.setDate(today.getDate() - b * 15);
      const start = new Date(end);
      start.setDate(end.getDate() - 14);
      const matches: DailySurveyRecord[] = [];
      for (let offset = 0; offset < 15; offset += 1) {
        const day = new Date(start);
        day.setDate(start.getDate() + offset);
        const rec = byDate.get(toLocalKey(day));
        if (rec) matches.push(rec);
      }
      const avg = (fn: (s: DailySurveyRecord) => number) =>
        matches.length
          ? Math.round((matches.reduce((sum, s) => sum + fn(s), 0) / matches.length) * 10) / 10
          : null;
      list.push({
        label: `${MONTHS[end.getMonth()]} ${end.getDate()}`,
        dateKey: toLocalKey(end),
        mood: avg((s) => s.moodRating),
        stress: avg((s) => s.stressRating),
        energy: avg((s) => s.energyScore),
      });
    }
    return list;
  }, [surveys, range]);

  const width = 580;
  const height = 215;
  const padLeft = 30;
  const padRight = 18;
  const padTop = 16;
  const padBottom = 30;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;

  const getX = (idx: number) =>
    points.length > 1 ? padLeft + (idx / (points.length - 1)) * innerW : padLeft + innerW / 2;
  const getY = (val: number) => padTop + (1 - val / 10) * innerH;

  const seriesConfig = [
    { key: 'mood' as const, label: 'Mood', color: '#8F74BC' },
    { key: 'stress' as const, label: 'Stress', color: '#EA8C55' },
    { key: 'energy' as const, label: 'Energy', color: '#6DB077' },
  ];

  const hasAnyData = points.some((p) => p.mood !== null || p.stress !== null || p.energy !== null);

  return (
    <div className="w-full">
      {/* Legend matching screenshot */}
      <div className="mb-2 flex flex-wrap items-center justify-end gap-4 text-xs font-medium text-[#574F46]">
        {seriesConfig.map((s) => (
          <span key={s.key} className="inline-flex items-center gap-1.5">
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: s.color }}
              aria-hidden="true"
            />
            <span>{s.label}</span>
          </span>
        ))}
      </div>

      <div className="relative w-full">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full select-none overflow-visible"
          role="img"
          aria-label="Wellness Snapshot chart showing Mood, Stress, and Energy scores"
        >
          {/* Y-axis horizontal gridlines */}
          {[0, 2, 4, 6, 8, 10].map((tick) => {
            const y = getY(tick);
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="#EFE8DE"
                  strokeWidth="1"
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-[#7A7168] text-[11px] tabular-nums"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {/* Vertical subtle day guides */}
          {points.map((pt, idx) => {
            const x = getX(idx);
            return (
              <g key={pt.dateKey}>
                <line
                  x1={x}
                  y1={padTop}
                  x2={x}
                  y2={height - padBottom}
                  stroke="#F5EFE7"
                  strokeWidth="1"
                />
                <text
                  x={x}
                  y={height - 8}
                  textAnchor="middle"
                  className="fill-[#6D645B] text-[11px]"
                >
                  {pt.label}
                </text>
              </g>
            );
          })}

          {/* Data series curves and points */}
          {seriesConfig.map((series) => {
            const validCoords = points
              .map((pt, idx) => {
                const value = pt[series.key];
                return value === null ? null : { x: getX(idx), y: getY(value), idx, value };
              })
              .filter((c): c is { x: number; y: number; idx: number; value: number } => c !== null);

            const pathD = buildSmoothPath(validCoords);
            return (
              <g key={series.key}>
                {pathD && (
                  <path
                    d={pathD}
                    fill="none"
                    stroke={series.color}
                    strokeWidth="2.6"
                    strokeLinecap="round"
                  />
                )}
                {validCoords.map((pt) => (
                  <circle
                    key={`${series.key}-${pt.idx}`}
                    cx={pt.x}
                    cy={pt.y}
                    r={hoveredIndex === pt.idx ? 5.2 : 3.8}
                    fill={series.color}
                    stroke="#FFFFFF"
                    strokeWidth="1.5"
                    className="transition-all"
                  />
                ))}
              </g>
            );
          })}

          {/* Invisible hover columns */}
          {points.map((pt, idx) => {
            const colW = points.length > 1 ? innerW / (points.length - 1) : innerW;
            const x = getX(idx);
            return (
              <rect
                key={`hit-${pt.dateKey}`}
                x={Math.max(padLeft - 8, x - colW / 2)}
                y={padTop}
                width={colW}
                height={innerH}
                fill="transparent"
                onMouseEnter={() => setHoveredIndex(idx)}
                onMouseLeave={() => setHoveredIndex(null)}
              />
            );
          })}
        </svg>

        {!hasAnyData && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center pb-5">
            <p className="rounded-full border border-[#E6DED2] bg-white/95 px-4 py-1.5 text-xs text-[#665E55] shadow-sm">
              Complete today&apos;s check-in to start charting your wellness trend.
            </p>
          </div>
        )}

        {hoveredIndex !== null && points[hoveredIndex] && points[hoveredIndex].mood !== null && (
          <div className="pointer-events-none absolute right-2 top-2 rounded-xl border border-[#E5DDD2] bg-white/95 px-3 py-2 text-xs shadow-md">
            <p className="font-semibold text-[#1E1B18]">{points[hoveredIndex].label}</p>
            <p className="mt-0.5 text-[#6D529C] tabular-nums">
              Mood: {points[hoveredIndex].mood}/10
            </p>
            <p className="text-[#C86D51] tabular-nums">
              Stress: {points[hoveredIndex].stress}/10
            </p>
            <p className="text-[#4B8554] tabular-nums">
              Energy: {points[hoveredIndex].energy}/10
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
