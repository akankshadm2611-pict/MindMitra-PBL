import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronLeft, ChevronRight } from 'lucide-react';
import { calculateStreak, getLocalDateKey } from '../lib/surveyData';

interface StreakCalendarProps {
  completedDateKeys: Set<string>;
  onSelectDate?: (dateKey: string) => void;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const DAY_HEADERS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

export function StreakCalendar({ completedDateKeys, onSelectDate }: StreakCalendarProps) {
  const [open, setOpen] = useState(false);
  const [viewDate, setViewDate] = useState(() => new Date());
  const containerRef = useRef<HTMLDivElement>(null);

  const streak = useMemo(() => calculateStreak(completedDateKeys), [completedDateKeys]);
  const todayKey = getLocalDateKey();

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const firstDayWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const cells: (number | null)[] = [];
  for (let i = 0; i < firstDayWeekday; i += 1) cells.push(null);
  for (let d = 1; d <= daysInMonth; d += 1) cells.push(d);

  const completedThisMonth = useMemo(() => {
    const prefix = `${year}-${String(month + 1).padStart(2, '0')}-`;
    let count = 0;
    completedDateKeys.forEach((key) => {
      if (key.startsWith(prefix)) count += 1;
    });
    return count;
  }, [completedDateKeys, year, month]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label={`Daily streak calendar: ${streak} day streak`}
        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-[#E7D8C9] bg-[#FDF5EC] px-3 py-1.5 text-sm font-semibold text-[#8A4728] transition-colors hover:border-[#C86D51] hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C86D51]"
      >
        <span role="img" aria-label="fire">
          🔥
        </span>
        <span className="tabular-nums">{streak}</span>
      </button>

      {open && (
        <div className="absolute right-0 top-12 z-50 w-[300px] rounded-2xl border border-[#E5DDD2] bg-[#FAF6F0]/95 p-4 shadow-[0_18px_45px_rgba(30,27,24,0.16)] backdrop-blur-xl sm:w-[320px]">
          {/* Calendar Header */}
          <div className="mb-3 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setViewDate(new Date(year, month - 1, 1))}
              aria-label="Previous month"
              className="flex h-8 w-8 items-center justify-center rounded-full text-[#574F46] hover:bg-white hover:text-[#1E1B18]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <h3 className="font-serif text-base font-medium text-[#1E1B18]">
              {MONTH_NAMES[month]} {year}
            </h3>
            <button
              type="button"
              onClick={() => setViewDate(new Date(year, month + 1, 1))}
              aria-label="Next month"
              className="flex h-8 w-8 items-center justify-center rounded-full text-[#574F46] hover:bg-white hover:text-[#1E1B18]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {/* Weekday Labels */}
          <div className="mb-1 grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-[#7B7167]">
            {DAY_HEADERS.map((dh) => (
              <span key={dh} className="py-1">
                {dh}
              </span>
            ))}
          </div>

          {/* Dates Grid */}
          <div className="grid grid-cols-7 gap-1">
            {cells.map((day, idx) => {
              if (day === null) {
                return <div key={`empty-${idx}`} className="h-9" />;
              }
              const dateKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
              const isCompleted = completedDateKeys.has(dateKey);
              const isToday = dateKey === todayKey;

              return (
                <button
                  key={dateKey}
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onSelectDate?.(dateKey);
                  }}
                  title={
                    isCompleted
                      ? `${dateKey}: View completed report`
                      : `${dateKey}: View date details`
                  }
                  className={`relative flex h-9 flex-col items-center justify-center rounded-lg text-xs tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#C86D51] ${
                    isCompleted
                      ? 'bg-[#E5F0E2] font-semibold text-[#2E5231] hover:bg-[#D5E7D1]'
                      : 'text-[#4A433B] hover:bg-[#EDE6DC]'
                  } ${isToday ? 'ring-2 ring-[#C86D51]' : ''}`}
                >
                  <span>{day}</span>
                  {isCompleted && (
                    <span className="absolute -bottom-0.5 right-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#4E7A52] text-white">
                      <Check className="h-2.5 w-2.5 stroke-[3]" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Summary Strip */}
          <div className="mt-4 flex items-center justify-between border-t border-[#E6DED3] pt-3 text-xs text-[#574F46]">
            <span>
              🔥 Streak: <strong className="text-[#1E1B18] tabular-nums">{streak}d</strong>
            </span>
            <span>
              This month:{' '}
              <strong className="text-[#2E5231] tabular-nums">{completedThisMonth}</strong>
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
