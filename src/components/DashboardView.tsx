import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BarChart2,
  Bell,
  BookOpen,
  ChevronDown,
  Flower2,
  HelpCircle,
  Home,
  Lightbulb,
  LogOut,
  Menu,
  Moon,
  Search,
  Smile,
  Sparkles,
  TrendingUp,
  User as UserIcon,
  X,
  Zap,
} from 'lucide-react';
import { LotusMark } from './LotusMark';
import { WellnessChart, ChartRange } from './WellnessChart';
import { StreakCalendar } from './StreakCalendar';
import { DailyReportModal } from './DailyReportModal';
import { JournalView } from './JournalView';
import { ReportsView } from './ReportsView';
import { getInitials } from '../lib/security';
import {
  energyToShortLabel,
  getDynamicInsight,
  getDynamicRecommendation,
  getDynamicThought,
  getLocalDateKey,
  sleepHoursToDisplay,
} from '../lib/surveyData';
import type { DailySurveyRecord } from '../types/survey';
import type { JournalEntryRecord } from '../types/journal';
import type { UserProfile } from '../types/user';

type SidebarSection =
  | 'dashboard'
  | 'reports'
  | 'analytics'
  | 'journal'
  | 'toolkit'
  | 'help';

interface DashboardViewProps {
  profile: UserProfile;
  surveys: DailySurveyRecord[];
  journals: JournalEntryRecord[];
  onJournalsChange: (updater: (prev: JournalEntryRecord[]) => JournalEntryRecord[]) => void;
  todaySurveyPending: boolean;
  onStartSurvey: () => void;
  onOpenAccount: () => void;
  onBackToLanding: () => void;
  onSignOut: () => void;
}

const SIDEBAR_ITEMS: { id: SidebarSection; label: string; Icon: React.ElementType }[] = [
  { id: 'dashboard', label: 'Dashboard', Icon: Home },
  { id: 'reports', label: 'Reports', Icon: BarChart2 },
  { id: 'analytics', label: 'Analytics', Icon: TrendingUp },
  { id: 'journal', label: 'Journal', Icon: BookOpen },
  { id: 'toolkit', label: 'Wellness Toolkit', Icon: Flower2 },
  { id: 'help', label: 'Help', Icon: HelpCircle },
];

export function DashboardView({
  profile,
  surveys,
  journals,
  onJournalsChange,
  todaySurveyPending,
  onStartSurvey,
  onOpenAccount,
  onBackToLanding,
  onSignOut,
}: DashboardViewProps) {
  const [activeSection, setActiveSection] = useState<SidebarSection>('dashboard');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [chartRange, setChartRange] = useState<ChartRange>('week');
  const [searchQuery, setSearchQuery] = useState('');
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [chatNoticeOpen, setChatNoticeOpen] = useState(false);
  const [breathingOpen, setBreathingOpen] = useState(false);
  const [selectedReportDate, setSelectedReportDate] = useState<string | null>(null);
  const [breathPhase, setBreathPhase] = useState<'Inhale' | 'Hold' | 'Exhale' | 'Rest'>('Inhale');
  const userMenuRef = useRef<HTMLDivElement>(null);
  const bellRef = useRef<HTMLDivElement>(null);

  const firstName = profile.fullName.trim().split(/\s+/)[0] || profile.fullName;
  const todayKey = getLocalDateKey();

  const sortedSurveys = useMemo(
    () => [...surveys].sort((a, b) => a.dateKey.localeCompare(b.dateKey)),
    [surveys],
  );

  const completedDateKeys = useMemo(
    () => new Set(sortedSurveys.map((s) => s.dateKey)),
    [sortedSurveys],
  );

  const todaySurvey = useMemo(
    () => sortedSurveys.find((s) => s.dateKey === todayKey) || null,
    [sortedSurveys, todayKey],
  );

  const latestSurvey = todaySurvey || sortedSurveys[sortedSurveys.length - 1] || null;
  const previousSurvey = useMemo(() => {
    if (!latestSurvey) return null;
    const idx = sortedSurveys.findIndex((s) => s.dateKey === latestSurvey.dateKey);
    return idx > 0 ? sortedSurveys[idx - 1] : null;
  }, [sortedSurveys, latestSurvey]);

  const moodDelta =
    latestSurvey && previousSurvey ? latestSurvey.moodRating - previousSurvey.moodRating : null;
  const stressDelta =
    latestSurvey && previousSurvey
      ? latestSurvey.stressRating - previousSurvey.stressRating
      : null;

  const insight = getDynamicInsight(todaySurvey || latestSurvey, profile);
  const recommendation = getDynamicRecommendation(todaySurvey || latestSurvey, profile);
  const latestJournalMood = useMemo(() => {
    if (journals.length === 0) return null;
    const latest = [...journals].sort((a, b) => b.dateKey.localeCompare(a.dateKey))[0];
    return latest?.moodLabel || null;
  }, [journals]);
  const thought = useMemo(
    () => getDynamicThought(todaySurvey || latestSurvey, sortedSurveys, latestJournalMood),
    [todaySurvey, latestSurvey, sortedSurveys, latestJournalMood],
  );
  const selectedReportSurvey = useMemo(
    () =>
      selectedReportDate
        ? sortedSurveys.find((s) => s.dateKey === selectedReportDate) || null
        : null,
    [selectedReportDate, sortedSurveys],
  );

  useEffect(() => {
    const handleOutside = (event: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target as Node)) {
        setUserMenuOpen(false);
      }
      if (bellRef.current && !bellRef.current.contains(event.target as Node)) {
        setBellOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    if (!breathingOpen) return;
    const phases: ('Inhale' | 'Hold' | 'Exhale' | 'Rest')[] = ['Inhale', 'Hold', 'Exhale', 'Rest'];
    let idx = 0;
    setBreathPhase('Inhale');
    const interval = window.setInterval(() => {
      idx = (idx + 1) % phases.length;
      setBreathPhase(phases[idx]);
    }, 4000);
    return () => window.clearInterval(interval);
  }, [breathingOpen]);

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col justify-between bg-[#F4F0E8] px-4 py-6">
      <div>
        {/* Brand */}
        <button
          type="button"
          onClick={onBackToLanding}
          className="mb-8 flex w-full flex-col items-center gap-1.5 text-center focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#C86D51]"
        >
          <LotusMark className="h-12 w-12" />
          <span className="font-serif text-[21px] font-medium text-[#1E1B18]">MindMitra</span>
        </button>

        {/* Navigation Links */}
        <nav aria-label="Dashboard navigation" className="space-y-1.5">
          {SIDEBAR_ITEMS.map(({ id, label, Icon }) => {
            const active = activeSection === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setActiveSection(id);
                  setMobileSidebarOpen(false);
                }}
                className={`flex w-full items-center gap-3 rounded-xl px-4 py-2.5 text-left text-[14px] font-medium transition-colors ${
                  active
                    ? 'bg-[#DDE6DA] text-[#1E2E1F]'
                    : 'text-[#4F4840] hover:bg-[#EAE4D9] hover:text-[#1E1B18]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Subtle botanical bottom accent matching reference */}
      <div aria-hidden="true" className="pointer-events-none mt-8 flex justify-center opacity-70">
        <svg viewBox="0 0 120 70" className="h-16 w-28">
          <path
            d="M60 64C36 60 18 44 12 22C34 22 50 38 60 64Z"
            fill="#C7D7C2"
            fillOpacity="0.65"
          />
          <path
            d="M60 64C84 60 102 44 108 22C86 22 70 38 60 64Z"
            fill="#B5C9B0"
            fillOpacity="0.55"
          />
          <path
            d="M60 64C46 48 44 26 60 10C76 26 74 48 60 64Z"
            fill="#D4C7E6"
            fillOpacity="0.7"
          />
        </svg>
      </div>
    </div>
  );

  const activeSidebarLabel =
    SIDEBAR_ITEMS.find((item) => item.id === activeSection)?.label || 'Dashboard';

  return (
    <div className="flex min-h-screen w-full bg-[#F7F3EC] text-[#1E1B18]">
      {/* Desktop Sidebar */}
      <aside className="sticky top-0 hidden h-screen w-[228px] shrink-0 border-r border-[#E6DED3] lg:block">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Slide-out Sidebar */}
      {mobileSidebarOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Sidebar menu"
        >
          <div
            className="fixed inset-0 bg-[#1E1B18]/40 backdrop-blur-[2px]"
            onClick={() => setMobileSidebarOpen(false)}
          />
          <div className="relative z-10 h-full w-[240px] max-w-[82vw] shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(false)}
              aria-label="Close sidebar"
              className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-white/70 text-[#4F4840]"
            >
              <X className="h-4 w-4" />
            </button>
            {renderSidebarContent()}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Navbar */}
        <header className="sticky top-0 z-30 flex h-[68px] items-center justify-between gap-3 border-b border-[#EAE2D6] bg-[#FAF6F0]/90 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Open menu"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E2D9CD] bg-white text-[#2A241E] lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="relative hidden w-full max-w-[340px] sm:block">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7C7268]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search..."
                className="w-full rounded-full border border-transparent bg-[#EAE3D8]/75 py-2 pl-10 pr-4 text-sm text-[#1E1B18] placeholder-[#7C7268] transition-colors focus:border-[#C86D51]/40 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2.5 sm:gap-3.5">
            {/* Fire Streak + Calendar */}
            <StreakCalendar
              completedDateKeys={completedDateKeys}
              onSelectDate={(dateKey) => setSelectedReportDate(dateKey)}
            />

            {/* Notification Bell */}
            <div ref={bellRef} className="relative">
              <button
                type="button"
                onClick={() => setBellOpen((prev) => !prev)}
                aria-label="Notifications"
                className="relative flex h-9 w-9 items-center justify-center rounded-full text-[#3F3933] transition-colors hover:bg-[#EAE3D8]/70"
              >
                <Bell className="h-5 w-5" />
                {todaySurveyPending && (
                  <span className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full bg-[#C86D51] ring-2 ring-[#FAF6F0]" />
                )}
              </button>
              {bellOpen && (
                <div className="absolute right-0 top-11 z-40 w-72 rounded-2xl border border-[#E5DDD2] bg-[#FAF6F0]/95 p-4 shadow-xl backdrop-blur-xl">
                  <p className="text-sm font-semibold text-[#1E1B18]">Notifications</p>
                  {todaySurveyPending ? (
                    <div className="mt-2.5 rounded-xl bg-white/80 p-3 text-xs text-[#4F4840]">
                      <p className="font-medium text-[#1E1B18]">Your today&apos;s survey is pending</p>
                      <button
                        type="button"
                        onClick={() => {
                          setBellOpen(false);
                          onStartSurvey();
                        }}
                        className="mt-2 font-medium text-[#C86D51] hover:underline"
                      >
                        Start 2-min check-in →
                      </button>
                    </div>
                  ) : (
                    <p className="mt-2 text-xs text-[#665E55]">
                      All caught up! Today&apos;s check-in is complete.
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* User Avatar & Dropdown */}
            <div ref={userMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setUserMenuOpen((prev) => !prev)}
                className="flex items-center gap-2 rounded-full py-1 pl-1 pr-2 transition-colors hover:bg-[#EAE3D8]/70"
              >
                <span className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full bg-[#3E6444] text-xs font-semibold text-white">
                  {profile.photoUrl ? (
                    <img
                      src={profile.photoUrl}
                      alt={profile.fullName}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    getInitials(profile.fullName)
                  )}
                </span>
                <span className="hidden text-sm font-medium text-[#1E1B18] sm:inline">
                  {firstName}
                </span>
                <ChevronDown className="h-4 w-4 text-[#665E55]" />
              </button>

              {userMenuOpen && (
                <div className="absolute right-0 top-12 z-40 w-56 overflow-hidden rounded-2xl border border-[#E5DDD2] bg-[#FAF6F0]/95 py-1.5 shadow-xl backdrop-blur-xl">
                  <div className="border-b border-[#E7DED3] px-4 py-2">
                    <p className="truncate text-sm font-medium text-[#1E1B18]">
                      {profile.fullName}
                    </p>
                    <p className="font-mono text-[11px] text-[#736A60]">{profile.mindMitraId}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setUserMenuOpen(false);
                      onOpenAccount();
                    }}
                    className="flex w-full items-center gap-2.5 px-4 py-2 text-left text-sm text-[#3F3933] hover:bg-white/75"
                  >
                    <UserIcon className="h-4 w-4" />
                    <span>My Account</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setUserMenuOpen(false);
                      onStartSurvey();
                    }}
                    className="flex w-full items-center gap-2.5 px-4 py-2 text-left text-sm text-[#3F3933] hover:bg-white/75"
                  >
                    <Sparkles className="h-4 w-4" />
                    <span>{todaySurvey ? 'Update Today\'s Survey' : 'Take Daily Survey'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setUserMenuOpen(false);
                      onBackToLanding();
                    }}
                    className="flex w-full items-center gap-2.5 px-4 py-2 text-left text-sm text-[#3F3933] hover:bg-white/75"
                  >
                    <Home className="h-4 w-4" />
                    <span>Landing Page</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setUserMenuOpen(false);
                      onSignOut();
                    }}
                    className="flex w-full items-center gap-2.5 border-t border-[#E7DED3] px-4 py-2 text-left text-sm text-[#A54026] hover:bg-white/75"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>Sign Out</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main View */}
        {activeSection === 'journal' ? (
          <JournalView
            uid={profile.uid}
            entries={journals}
            onEntriesChange={onJournalsChange}
          />
        ) : activeSection === 'reports' ? (
          <ReportsView
            profile={profile}
            surveys={sortedSurveys}
            journals={journals}
            onSelectDate={(dateKey) => setSelectedReportDate(dateKey)}
            onStartSurvey={onStartSurvey}
          />
        ) : activeSection !== 'dashboard' ? (
          <main className="flex flex-1 flex-col items-center justify-center px-6 py-20 text-center">
            <h1 className="font-serif text-3xl font-medium text-[#1E1B18]">{activeSidebarLabel}</h1>
          </main>
        ) : (
          <main className="relative flex-1 pb-24">
            {/* Soft Greeting Banner with window light background */}
            <div className="relative overflow-hidden border-b border-[#EDE6DB] bg-[#F5EFE6]">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 right-0 hidden w-[55%] md:block"
              >
                <img
                  src="/src/assets/images/mindmitra_hero_window_1798006401635.jpg"
                  alt=""
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover object-[70%_18%] opacity-40"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-[#F5EFE6] via-[#F5EFE6]/75 to-transparent" />
              </div>

              <div className="relative z-10 mx-auto max-w-[1320px] px-4 py-7 sm:px-6 lg:px-8">
                <h1 className="font-serif text-[clamp(1.75rem,3vw,2.35rem)] font-medium text-[#1E1B18]">
                  Hello, {firstName}!
                </h1>
                <p className="mt-1 text-sm text-[#4D463F] sm:text-[15px]">
                  It&apos;s great to see you back. Here&apos;s how you feel today! ♡
                </p>
              </div>
            </div>

            {/* Bento Grid faithfully matching reference screenshot */}
            <div className="mx-auto grid max-w-[1320px] grid-cols-1 gap-5 px-4 pt-6 sm:px-6 lg:grid-cols-12 lg:gap-6 lg:px-8">
              {/* LEFT COLUMN */}
              <div className="flex flex-col gap-5 lg:col-span-7">
                {/* Wellness Snapshot Chart Card */}
                <section className="rounded-2xl border border-[#EDE6DB] bg-white p-5 shadow-[0_6px_24px_rgba(30,27,24,0.04)] sm:p-6">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                    <h2 className="font-sans text-base font-semibold text-[#1E1B18] sm:text-[17px]">
                      Your Wellness Snapshot
                    </h2>

                    <div className="flex items-center rounded-full border border-[#E6DED2] bg-[#FAF7F2] p-0.5 text-xs font-medium">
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
                          onClick={() => setChartRange(tab.id)}
                          className={`rounded-full px-3 py-1 transition-colors ${
                            chartRange === tab.id
                              ? 'bg-[#2E5035] text-white'
                              : 'text-[#574F46] hover:text-[#1E1B18]'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <WellnessChart surveys={sortedSurveys} range={chartRange} />
                </section>

                {/* Today's Insight Card */}
                <section className="relative overflow-hidden rounded-2xl border border-[#DCE5D7] bg-[#E5ECDE] p-5 sm:p-6">
                  <div className="relative z-10 max-w-[85%]">
                    <h2 className="flex items-center gap-2 font-sans text-base font-semibold text-[#1E1B18]">
                      <Lightbulb className="h-4 w-4 text-[#C99124]" />
                      <span>Today&apos;s Insight</span>
                    </h2>
                    <p className="mt-2 text-sm font-medium text-[#2A3B2C]">{insight.headline}</p>
                    <p className="mt-1 text-sm leading-relaxed text-[#465747]">{insight.body}</p>
                  </div>
                  <svg
                    viewBox="0 0 80 80"
                    aria-hidden="true"
                    className="pointer-events-none absolute -bottom-2 -right-1 h-24 w-24 opacity-50"
                  >
                    <path d="M40 72C18 62 12 36 16 14C38 22 50 42 40 72Z" fill="#7C9E76" />
                    <path d="M42 70C62 56 68 34 62 18C48 30 40 48 42 70Z" fill="#5D8059" />
                  </svg>
                </section>

                {/* Your Wellness Recommendation Card */}
                <section className="rounded-2xl border border-[#F0DCC9] bg-[#F8EBDD] p-5 sm:p-6">
                  <h2 className="font-sans text-base font-semibold text-[#1E1B18]">
                    Your Wellness Recommendation
                  </h2>

                  <div className="mt-3.5 flex flex-col gap-4 sm:flex-row sm:items-center">
                    <div className="aspect-[16/10] w-full shrink-0 overflow-hidden rounded-xl bg-[#EADCCE] sm:w-44">
                      <img
                        src={recommendation.image}
                        alt="Calm wellness activity"
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium leading-relaxed text-[#2A241E]">
                        {recommendation.title}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-[#5C5147]">
                        {recommendation.description}
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          recommendation.actionLabel === 'Take Survey'
                            ? onStartSurvey()
                            : setBreathingOpen(true)
                        }
                        className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-[#8E7D6F]/60 bg-white/75 px-4 py-1.5 text-xs font-medium text-[#2A241E] transition-colors hover:border-[#C86D51] hover:bg-white hover:text-[#C86D51]"
                      >
                        <span>{recommendation.actionLabel}</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </section>
              </div>

              {/* RIGHT COLUMN */}
              <div className="flex flex-col gap-5 lg:col-span-5">
                {/* 4 Pastel Stat Cards — 2x2 grid so labels like "Moderate" never overflow */}
                <div className="grid grid-cols-2 gap-3.5">
                  {/* Mood */}
                  <div className="min-w-0 rounded-2xl border border-[#DAE6D7] bg-[#E8F1E5] p-4">
                    <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#6BB074]/20 text-[#3F7A48]">
                      <Smile className="h-5 w-5" />
                    </div>
                    <p className="mt-3 text-xs font-medium text-[#4F5D50]">Mood</p>
                    <p className="mt-0.5 truncate font-sans text-lg font-bold text-[#1E1B18] tabular-nums sm:text-xl">
                      {latestSurvey ? `${latestSurvey.moodRating} / 10` : '—'}
                    </p>
                    <p className="mt-1 truncate text-[11px] font-medium text-[#466E4C] tabular-nums">
                      {moodDelta !== null
                        ? `${moodDelta >= 0 ? '▲ +' : '▼ '}${moodDelta} from prev`
                        : latestSurvey?.moodEmotion || 'No entry yet'}
                    </p>
                  </div>

                  {/* Energy */}
                  <div className="min-w-0 rounded-2xl border border-[#F2DFCE] bg-[#FAEBDE] p-4">
                    <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E89656]/20 text-[#C26C2C]">
                      <Zap className="h-5 w-5" />
                    </div>
                    <p className="mt-3 text-xs font-medium text-[#6B5A4D]">Energy</p>
                    <p className="mt-0.5 truncate font-sans text-lg font-bold text-[#1E1B18] sm:text-xl">
                      {latestSurvey ? energyToShortLabel(latestSurvey.energyLevel) : '—'}
                    </p>
                    <p className="mt-1 truncate text-[11px] font-medium text-[#8C5B35]">
                      {latestSurvey ? latestSurvey.motivationLevel : 'No entry yet'}
                    </p>
                  </div>

                  {/* Stress */}
                  <div className="min-w-0 rounded-2xl border border-[#E2D9F0] bg-[#EFE9F7] p-4">
                    <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#8F74BC]/20 text-[#694F94]">
                      <Flower2 className="h-5 w-5" />
                    </div>
                    <p className="mt-3 text-xs font-medium text-[#5A5068]">Stress</p>
                    <p className="mt-0.5 truncate font-sans text-lg font-bold text-[#1E1B18] tabular-nums sm:text-xl">
                      {latestSurvey ? `${latestSurvey.stressRating} / 10` : '—'}
                    </p>
                    <p className="mt-1 truncate text-[11px] font-medium text-[#685094] tabular-nums">
                      {stressDelta !== null
                        ? `${stressDelta > 0 ? '▲ +' : stressDelta < 0 ? '▼ ' : ''}${stressDelta} from prev`
                        : latestSurvey?.overwhelmLevel || 'No entry yet'}
                    </p>
                  </div>

                  {/* Sleep */}
                  <div className="min-w-0 rounded-2xl border border-[#D4E3F2] bg-[#E6F0FA] p-4">
                    <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#5C8CC2]/20 text-[#356396]">
                      <Moon className="h-5 w-5" />
                    </div>
                    <p className="mt-3 text-xs font-medium text-[#4A5A6B]">Sleep</p>
                    <p className="mt-0.5 truncate font-sans text-lg font-bold text-[#1E1B18] tabular-nums sm:text-xl">
                      {latestSurvey ? sleepHoursToDisplay(latestSurvey.sleepHours) : '—'}
                    </p>
                    <p className="mt-1 truncate text-[11px] font-medium text-[#3D6591]">
                      {latestSurvey ? latestSurvey.sleepQuality : 'No entry yet'}
                    </p>
                  </div>
                </div>

                {/* Chat with Mitra Banner Card */}
                <section className="relative overflow-hidden rounded-2xl border border-[#E2D9EC] bg-gradient-to-r from-[#ECE2F5] via-[#F2E9F2] to-[#F6ECE4] p-6">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 right-0 w-[52%]"
                  >
                    <img
                      src="/src/assets/images/mindmitra_hero_window_1798006401635.jpg"
                      alt=""
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover object-[78%_20%]"
                    />
                    <div className="absolute inset-0 bg-gradient-to-r from-[#EDE3F4] via-[#EDE3F4]/70 to-transparent" />
                  </div>

                  <div className="relative z-10 max-w-[62%]">
                    <h2 className="font-serif text-xl font-medium text-[#1E1B18]">
                      Chat with Mitra
                    </h2>
                    <p className="mt-1.5 text-sm leading-relaxed text-[#463F4D]">
                      A friend who listens, understands and supports you{' '}
                      <span className="text-[#C86D51]">♥</span>
                    </p>
                    <button
                      type="button"
                      onClick={() => setChatNoticeOpen(true)}
                      className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#314E3A] px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-[#243B2B]"
                    >
                      <span>Start Chat</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                    {chatNoticeOpen && (
                      <p className="mt-2 text-xs font-medium text-[#5A4C6B]">
                        Chat companion is coming soon.
                      </p>
                    )}
                  </div>
                </section>

                {/* Misty Mountain Quote Card */}
                <section className="relative flex min-h-[168px] flex-1 items-center justify-center overflow-hidden rounded-2xl border border-[#DFD8CC] bg-gradient-to-b from-[#F5E1CD] via-[#DDDDE5] to-[#C2D1C6] p-6 text-center">
                  <svg
                    viewBox="0 0 420 140"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-28 w-full"
                  >
                    <path d="M0 95 Q90 45 190 82 T420 68 L420 140 L0 140 Z" fill="#AABBB8" fillOpacity="0.55" />
                    <path d="M0 108 Q130 62 245 96 T420 82 L420 140 L0 140 Z" fill="#7D968B" fillOpacity="0.55" />
                    <path d="M0 120 Q80 95 160 122 T420 104 L420 140 L0 140 Z" fill="#5D7864" fillOpacity="0.65" />
                  </svg>
                  <p className="relative z-10 font-serif text-xl italic leading-snug text-[#1E2A22] sm:text-2xl">
                    {thought.line1}
                    <br />
                    {thought.line2}
                  </p>
                </section>
              </div>
            </div>
          </main>
        )}
      </div>

      {/* Floating Pending Daily Survey Pill (only visible when today's survey was skipped / not completed) */}
      {todaySurveyPending && (
        <button
          type="button"
          onClick={onStartSurvey}
          className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-full border border-[#C86D51]/40 bg-[#FAF5EE]/95 px-5 py-2.5 text-sm font-medium text-[#1E1B18] shadow-[0_12px_32px_rgba(30,27,24,0.18)] backdrop-blur-md transition-transform hover:-translate-y-0.5 hover:border-[#C86D51]"
        >
          <span>Your today&apos;s survey is pending</span>
          <ArrowRight className="h-4 w-4 text-[#C86D51]" />
        </button>
      )}

      {/* Daily Report Modal (opened when clicking any date on the calendar) */}
      <DailyReportModal
        dateKey={selectedReportDate}
        survey={selectedReportSurvey}
        profile={profile}
        onClose={() => setSelectedReportDate(null)}
        onStartTodaySurvey={onStartSurvey}
      />

      {/* Calm Guided Breathing Quick Modal */}
      {breathingOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#2C251E]/40 px-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => setBreathingOpen(false)}
        >
          <div
            className="relative w-full max-w-sm rounded-3xl border border-white/65 bg-[#F8F3EC]/92 p-8 text-center shadow-2xl backdrop-blur-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setBreathingOpen(false)}
              aria-label="Close breathing guide"
              className="absolute right-4 top-4 rounded-full p-2 text-[#5C544C] hover:bg-white/60"
            >
              <X className="h-5 w-5" />
            </button>
            <h3 className="font-serif text-2xl font-medium text-[#1E1B18]">Quiet Breathing Pause</h3>
            <p className="mt-1 text-xs text-[#665E55]">4 seconds each phase · Follow the circle</p>
            <div
              className={`mx-auto my-8 flex h-36 w-36 items-center justify-center rounded-full bg-[#DCE8D8] font-serif text-xl font-medium text-[#2E4D32] shadow-inner transition-transform duration-[3800ms] ease-in-out ${
                breathPhase === 'Inhale' || breathPhase === 'Hold' ? 'scale-110' : 'scale-90'
              }`}
            >
              {breathPhase}
            </div>
            <button
              type="button"
              onClick={() => setBreathingOpen(false)}
              className="w-full rounded-full bg-[#C86D51] py-2.5 text-sm font-medium text-white hover:bg-[#B35A3F]"
            >
              I feel a little calmer
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
