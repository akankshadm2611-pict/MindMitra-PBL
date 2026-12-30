/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import type { User } from 'firebase/auth';
import { collection, doc, getDoc, getDocs, limit, query, where } from 'firebase/firestore';
import { ArrowRight, Menu, Play, X } from 'lucide-react';
import { LotusMark } from './components/LotusMark';
import { AuthModal, AuthMode } from './components/AuthModal';
import { AccountModal } from './components/AccountModal';
import { DemoModal } from './components/DemoModal';
import { DailySurveyView } from './components/DailySurveyModal';
import { DashboardView } from './components/DashboardView';
import { OperationType, auth, db, handleFirestoreError } from './lib/firebase';
import { getInitials } from './lib/security';
import { getLocalDateKey } from './lib/surveyData';
import type { DailySurveyRecord } from './types/survey';
import type { JournalEntryRecord } from './types/journal';
import type { UserProfile } from './types/user';

type AppView = 'landing' | 'survey' | 'dashboard';

const HERO_IMAGE = '/src/assets/images/mindmitra_hero_window_1798006401635.jpg';

const NAV_LINKS = [
  { label: 'Home', href: '#home' },
  { label: 'Features', href: '#how-it-works' },
  { label: 'How it Works', href: '#how-it-works' },
  { label: 'About', href: '#about' },
];

const HOW_IT_WORKS_STEPS = [
  {
    step: 1,
    title: 'Personalized Check-ins',
    description: 'Tracking your responses, mood, stress and overall mental well-being',
    image: '/src/assets/images/mindmitra_step_checkin_1798006403329.jpg',
    alt: 'Woman checking in on her phone by a sunlit window',
  },
  {
    step: 2,
    title: 'Mood Analysis',
    description: 'Video / Audio expression analysis for Daily, Weekly & Monthly Wellness Reports',
    image: '/src/assets/images/mindmitra_step_journal_1798006404050.jpg',
    alt: 'Woman writing reflections in an open notebook on a wooden desk',
  },
  {
    step: 3,
    title: 'Self-care Recommendations',
    description: 'Personalized self-care recommendations to support your mental well-being',
    image: '/src/assets/images/mindmitra_step_meditate_1798006405303.jpg',
    alt: 'Woman practicing calm meditation in a bright sunlit living room',
  },
];

export default function App() {
  // Always open on the landing page first every time the site loads.
  const [appView, setAppView] = useState<AppView>('landing');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [authModal, setAuthModal] = useState<{ open: boolean; mode: AuthMode }>({
    open: false,
    mode: 'signup',
  });
  const [demoOpen, setDemoOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);

  // Firebase Auth Readiness Gate + Signed-in profile & surveys
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [surveys, setSurveys] = useState<DailySurveyRecord[]>([]);
  const [journals, setJournals] = useState<JournalEntryRecord[]>([]);

  const loadUserSurveys = useCallback(async (uid: string): Promise<DailySurveyRecord[]> => {
    const path = `users/${uid}/surveys`;
    try {
      const q = query(collection(db, 'users', uid, 'surveys'), where('uid', '==', uid), limit(100));
      const snap = await getDocs(q);
      const list = snap.docs.map((d) => d.data() as DailySurveyRecord);
      setSurveys(list);
      return list;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  }, []);

  const loadUserJournals = useCallback(async (uid: string): Promise<JournalEntryRecord[]> => {
    const path = `users/${uid}/journals`;
    try {
      const q = query(collection(db, 'users', uid, 'journals'), where('uid', '==', uid), limit(100));
      const snap = await getDocs(q);
      const list = snap.docs.map((d) => d.data() as JournalEntryRecord);
      setJournals(list);
      return list;
    } catch {
      // Non-blocking: journal gallery falls back to empty if offline
      return [];
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setUserProfile(null);
        setSurveys([]);
        setJournals([]);
        setAuthReady(true);
        return;
      }

      try {
        const profileSnap = await getDoc(doc(db, 'users', user.uid));
        if (profileSnap.exists()) {
          const profile = profileSnap.data() as UserProfile;
          setUserProfile(profile);
          await Promise.all([loadUserSurveys(user.uid), loadUserJournals(user.uid)]);
        } else {
          setUserProfile(null);
          setSurveys([]);
          setJournals([]);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
      } finally {
        setAuthReady(true);
      }
    });

    return unsubscribe;
  }, [loadUserSurveys, loadUserJournals]);

  const openAuth = (mode: AuthMode) => {
    setMobileMenuOpen(false);
    setAuthModal({ open: true, mode });
  };

  const handleProfileReady = async (
    profile: UserProfile,
    meta?: { isNewSignup?: boolean },
  ) => {
    setUserProfile(profile);
    if (meta?.isNewSignup) {
      // Wait for user to copy MindMitra ID & click "Continue to Daily Check-in"
      setSurveys([]);
      setJournals([]);
      return;
    }

    // Returning user logging in: check if today's daily survey is already completed
    const [loaded] = await Promise.all([
      loadUserSurveys(profile.uid),
      loadUserJournals(profile.uid),
    ]);
    const todayKey = getLocalDateKey();
    const doneToday = loaded.some((s) => s.dateKey === todayKey);
    setAppView(doneToday ? 'dashboard' : 'survey');
  };

  const handleContinueAfterSignup = (profile: UserProfile) => {
    setUserProfile(profile);
    setAppView('survey');
  };

  const handleSurveyComplete = (record: DailySurveyRecord) => {
    setSurveys((prev) => {
      const filtered = prev.filter((s) => s.dateKey !== record.dateKey);
      return [...filtered, record];
    });
    setAppView('dashboard');
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setUserProfile(null);
    setFirebaseUser(null);
    setSurveys([]);
    setJournals([]);
    setAccountOpen(false);
    setMobileMenuOpen(false);
    setAppView('landing');
  };

  const isFullySignedIn = Boolean(userProfile);
  const needsProfileCompletion = authReady && Boolean(firebaseUser) && !userProfile;
  const firstName =
    userProfile?.fullName?.split(/\s+/)[0] || firebaseUser?.displayName?.split(/\s+/)[0] || 'Account';

  const todayKey = getLocalDateKey();
  const todaySurvey = surveys.find((s) => s.dateKey === todayKey) || null;
  const todaySurveyPending = isFullySignedIn && !todaySurvey;

  // -------- DAILY SURVEY VIEW --------
  if (appView === 'survey' && userProfile) {
    return (
      <DailySurveyView
        uid={userProfile.uid}
        firstName={firstName}
        existingTodaySurvey={todaySurvey}
        onComplete={handleSurveyComplete}
        onSkip={() => setAppView('dashboard')}
      />
    );
  }

  // -------- DASHBOARD VIEW --------
  if (appView === 'dashboard' && userProfile) {
    return (
      <>
        <DashboardView
          profile={userProfile}
          surveys={surveys}
          journals={journals}
          onJournalsChange={setJournals}
          todaySurveyPending={todaySurveyPending}
          onStartSurvey={() => setAppView('survey')}
          onOpenAccount={() => setAccountOpen(true)}
          onBackToLanding={() => setAppView('landing')}
          onSignOut={handleSignOut}
        />
        <AccountModal
          isOpen={accountOpen}
          profile={userProfile}
          onClose={() => setAccountOpen(false)}
          onSignOut={handleSignOut}
          onProfileUpdated={(updated) => setUserProfile(updated)}
        />
      </>
    );
  }

  // -------- LANDING PAGE (unchanged display, shown first on every visit) --------
  return (
    <div className="min-h-screen w-full bg-[#FFFFFF] text-[#1E1B18] overflow-x-clip">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-[#EAE4DC] bg-[#FFFFFF]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-[68px] max-w-[1440px] items-center justify-between gap-4 px-4 sm:h-[72px] sm:gap-6 sm:px-8 lg:px-14 xl:px-20">
          {/* Brand */}
          <a
            href="#home"
            className="flex shrink-0 items-center gap-2.5 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#C86D51]"
          >
            <LotusMark className="h-9 w-9 shrink-0 sm:h-10 sm:w-10" />
            <span className="font-serif text-[22px] font-medium tracking-[-0.01em] text-[#1E1B18]">
              MindMitra
            </span>
          </a>

          {/* Desktop Navigation */}
          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-8 md:flex"
          >
            {NAV_LINKS.map((link) => (
              <a
                key={link.label}
                href={link.href}
                className="whitespace-nowrap shrink-0 text-[15px] font-normal text-[#3F3933] transition-colors duration-150 hover:text-[#C86D51] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#C86D51]"
              >
                {link.label}
              </a>
            ))}
          </nav>

          {/* Desktop Action Buttons / Account Control */}
          <div className="hidden shrink-0 items-center gap-3 md:flex">
            {isFullySignedIn && userProfile ? (
              <>
                <button
                  type="button"
                  onClick={() => setAppView(todaySurveyPending ? 'survey' : 'dashboard')}
                  className="whitespace-nowrap shrink-0 rounded-lg bg-[#C86D51] px-4 py-2 text-[14px] font-medium text-white shadow-sm transition-colors duration-150 hover:bg-[#B35A3F]"
                >
                  Dashboard
                </button>
                <button
                  type="button"
                  onClick={() => setAccountOpen(true)}
                  className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-[#DCD4CA] bg-[#FAF7F2] py-1.5 pl-1.5 pr-3.5 text-[14px] font-medium text-[#1E1B18] transition-colors hover:border-[#C86D51] hover:text-[#C86D51]"
                >
                  <span className="flex h-7 w-7 items-center justify-center overflow-hidden rounded-full bg-[#EDE5DA] text-xs font-semibold text-[#5C544C]">
                    {userProfile.photoUrl ? (
                      <img
                        src={userProfile.photoUrl}
                        alt={userProfile.fullName}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      getInitials(userProfile.fullName)
                    )}
                  </span>
                  <span>{firstName}</span>
                </button>
              </>
            ) : needsProfileCompletion ? (
              <button
                type="button"
                onClick={() => openAuth('signup')}
                className="whitespace-nowrap shrink-0 rounded-lg bg-[#C86D51] px-5 py-2 text-[14px] font-medium text-white shadow-sm transition-colors duration-150 hover:bg-[#B35A3F]"
              >
                Complete Profile
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => openAuth('login')}
                  className="whitespace-nowrap shrink-0 rounded-lg border border-[#DCD4CA] bg-white px-4 py-2 text-[14px] font-medium text-[#2A2520] transition-colors duration-150 hover:border-[#C86D51] hover:text-[#C86D51] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C86D51]"
                >
                  Log in
                </button>
                <button
                  type="button"
                  onClick={() => openAuth('signup')}
                  className="whitespace-nowrap shrink-0 rounded-lg bg-[#C86D51] px-5 py-2 text-[14px] font-medium text-white shadow-sm transition-colors duration-150 hover:bg-[#B35A3F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C86D51]"
                >
                  Sign Up
                </button>
              </>
            )}
          </div>

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-expanded={mobileMenuOpen}
            aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#E3DCD3] text-[#1E1B18] transition-colors hover:bg-[#F8F6F1] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C86D51] md:hidden"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {/* Mobile Dropdown Navigation */}
        {mobileMenuOpen && (
          <div className="border-t border-[#EAE4DC] bg-[#FFFFFF] px-5 pb-6 pt-4 md:hidden">
            <nav aria-label="Mobile navigation" className="flex flex-col space-y-1">
              {NAV_LINKS.map((link) => (
                <a
                  key={link.label}
                  href={link.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-lg px-3 py-2.5 text-[15px] font-medium text-[#2A2520] transition-colors hover:bg-[#F8F6F1] hover:text-[#C86D51]"
                >
                  {link.label}
                </a>
              ))}
            </nav>
            <div className="mt-4 flex flex-col gap-2.5 border-t border-[#EAE4DC] pt-4 sm:flex-row">
              {isFullySignedIn && userProfile ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setAppView(todaySurveyPending ? 'survey' : 'dashboard');
                    }}
                    className="w-full rounded-lg bg-[#C86D51] px-5 py-2.5 text-[14px] font-medium text-white transition-colors hover:bg-[#B35A3F]"
                  >
                    Dashboard
                  </button>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="w-full rounded-lg border border-[#DCD4CA] bg-white px-4 py-2.5 text-[14px] font-medium text-[#2A2520] transition-colors hover:border-[#C86D51]"
                  >
                    Sign Out
                  </button>
                </>
              ) : needsProfileCompletion ? (
                <button
                  type="button"
                  onClick={() => openAuth('signup')}
                  className="w-full rounded-lg bg-[#C86D51] px-5 py-2.5 text-[14px] font-medium text-white transition-colors hover:bg-[#B35A3F]"
                >
                  Complete Profile
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => openAuth('login')}
                    className="w-full rounded-lg border border-[#DCD4CA] bg-white px-4 py-2.5 text-[14px] font-medium text-[#2A2520] transition-colors hover:border-[#C86D51] hover:text-[#C86D51]"
                  >
                    Log in
                  </button>
                  <button
                    type="button"
                    onClick={() => openAuth('signup')}
                    className="w-full rounded-lg bg-[#C86D51] px-5 py-2.5 text-[14px] font-medium text-white transition-colors hover:bg-[#B35A3F]"
                  >
                    Sign Up
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      <main>
        {/* Hero Section — unified seamless composition matching the reference preview on all screen sizes */}
        <section
          id="home"
          className="relative w-full overflow-hidden border-b border-[#EFEAE1] bg-[#F7F4EC]"
        >
          <div className="relative mx-auto flex min-h-[290px] max-w-[1440px] items-center sm:min-h-[380px] md:min-h-[440px] lg:min-h-[540px] xl:min-h-[600px]">
            {/* Full-height right-anchored lifestyle photo visible on ALL devices */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 w-[92%] sm:w-[88%] md:w-[84%] lg:w-[78%] xl:w-[76%]"
            >
              <img
                src={HERO_IMAGE}
                alt="Woman smiling peacefully by a sunlit window holding a warm ceramic mug"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover object-[86%_22%] sm:object-[82%_26%] lg:object-[78%_28%]"
              />
              {/* Seamless left-side cream fade guaranteeing crisp text contrast */}
              <div className="absolute inset-0 bg-gradient-to-r from-[#F7F4EC] via-[#F7F4EC]/94 via-[38%] to-transparent to-[72%] sm:via-[#F7F4EC]/90 sm:via-[32%] sm:to-[66%] lg:via-[28%] lg:to-[58%]" />
              {/* Gentle right-edge feather only on ultra-wide monitors (>1440px) */}
              <div className="absolute inset-y-0 right-0 hidden w-20 bg-gradient-to-l from-[#F7F4EC] to-transparent 2xl:block" />
            </div>

            {/* Text Column scaled proportionally so spacing beside the woman matches across viewports */}
            <div className="relative z-10 w-full px-4 py-10 sm:px-8 sm:py-14 lg:px-14 lg:py-20 xl:px-20">
              <div className="max-w-[58%] sm:max-w-[54%] md:max-w-[49%] lg:max-w-[46%] xl:max-w-[540px]">
                <h1 className="font-serif text-[clamp(1.65rem,4.1vw,3.75rem)] font-medium leading-[1.12] tracking-[-0.02em] text-[#1E1B18] [text-wrap:balance]">
                  Understand Your Mind, Every Day
                </h1>

                <p className="mt-3 max-w-[470px] text-[clamp(0.8125rem,1.4vw,1.0625rem)] leading-[1.58] text-[#433D36] sm:mt-4 lg:mt-5">
                  A personalized wellness companion that analyzes your expressions, voice, and
                  responses to track your mood, stress and overall mental well-being.
                </p>

                {/* CTA Controls */}
                <div className="mt-5 flex flex-wrap items-center gap-3 sm:mt-7 sm:gap-5 lg:mt-8 lg:gap-6">
                  <button
                    type="button"
                    onClick={() =>
                      isFullySignedIn
                        ? setAppView(todaySurveyPending ? 'survey' : 'dashboard')
                        : openAuth('signup')
                    }
                    className="inline-flex min-h-[40px] items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-[#C86D51] px-4 py-2 text-[13px] font-medium text-white shadow-sm transition-colors duration-150 hover:bg-[#B35A3F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C86D51] sm:min-h-[46px] sm:gap-2 sm:px-6 sm:py-2.5 sm:text-[14px] lg:min-h-[48px] lg:px-7 lg:py-3 lg:text-[15px]"
                  >
                    <span>
                      {isFullySignedIn
                        ? 'Open Dashboard'
                        : needsProfileCompletion
                          ? 'Complete Profile'
                          : 'Get Started'}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setDemoOpen(true)}
                    className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap text-[13px] font-medium text-[#C86D51] transition-colors duration-150 hover:text-[#9F4E35] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#C86D51] sm:min-h-[44px] sm:gap-2 sm:text-[14px] lg:text-[15px]"
                  >
                    <span>Watch Demo</span>
                    <Play className="h-3 w-3 shrink-0 fill-current sm:h-3.5 sm:w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* How it Works Section */}
        <section
          id="how-it-works"
          className="scroll-mt-20 bg-[#FFFFFF] py-14 sm:py-20 lg:py-24"
        >
          <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-14 xl:px-20">
            <h2 className="text-center font-serif text-[clamp(1.85rem,3vw,2.4rem)] font-medium tracking-[-0.015em] text-[#1E1B18]">
              How it Works
            </h2>

            <div className="mt-10 grid grid-cols-1 gap-8 sm:mt-12 md:grid-cols-3 md:gap-7 lg:gap-8">
              {HOW_IT_WORKS_STEPS.map((item) => (
                <article key={item.step} className="group flex flex-col">
                  <div className="aspect-[16/10] w-full overflow-hidden rounded-xl bg-[#F5F0E9] shadow-[0_2px_10px_rgba(30,27,24,0.05)]">
                    <img
                      src={item.image}
                      alt={item.alt}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover object-center transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                    />
                  </div>

                  <div className="mt-5 flex items-start gap-3">
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#C86D51] text-[13px] font-semibold tabular-nums text-white">
                      {item.step}
                    </span>
                    <div>
                      <h3 className="font-sans text-[16px] font-semibold leading-snug text-[#1E1B18]">
                        {item.title}
                      </h3>
                      <p className="mt-1 text-[14px] leading-relaxed text-[#5C544C]">
                        {item.description}
                      </p>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Quiet Reflection Band */}
        <section
          id="about"
          className="scroll-mt-20 border-t border-[#EFEAE1] bg-[#F7F3EE] py-16 sm:py-20"
        >
          <div className="mx-auto max-w-[680px] px-5 text-center sm:px-8">
            <h2 className="font-serif text-[clamp(1.6rem,2.6vw,2.15rem)] font-medium tracking-[-0.015em] text-[#1E1B18] [text-wrap:balance]">
              Make space to check in with yourself.
            </h2>
            <p className="mt-4 text-[16px] leading-[1.7] text-[#4E463F]">
              Some days feel light, others feel heavy. MindMitra meets you gently where you are—helping
              you pause, notice your mood, and care for your mind one quiet step at a time.
            </p>
            <button
              type="button"
              onClick={() =>
                isFullySignedIn
                  ? setAppView(todaySurveyPending ? 'survey' : 'dashboard')
                  : openAuth('signup')
              }
              className="mt-7 inline-flex items-center gap-2 text-[15px] font-medium text-[#C86D51] transition-colors hover:text-[#9F4E35] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#C86D51]"
            >
              <span>{isFullySignedIn ? 'Go to dashboard' : 'Begin your daily check-in'}</span>
              <ArrowRight className="h-4 w-4 shrink-0" />
            </button>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-[#E6DED3] bg-[#F2ECE4]">
        <div className="mx-auto max-w-[1440px] px-4 py-12 sm:px-8 sm:py-14 lg:px-14 xl:px-20">
          <div className="grid grid-cols-1 gap-10 md:grid-cols-12 md:gap-8">
            {/* Brand column */}
            <div className="md:col-span-6">
              <a
                href="#home"
                className="inline-flex items-center gap-2.5 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#C86D51]"
              >
                <LotusMark className="h-10 w-10 shrink-0" />
                <span className="font-serif text-[21px] font-medium tracking-[-0.01em] text-[#1E1B18]">
                  MindMitra
                </span>
              </a>
              <p className="mt-3 max-w-sm text-[14px] leading-relaxed text-[#574F46]">
                A gentle space to pause, reflect, and stay connected with how you feel—every single day.
              </p>
            </div>

            {/* Explore links */}
            <div className="md:col-span-3">
              <h3 className="font-sans text-[14px] font-semibold text-[#1E1B18]">Explore</h3>
              <ul className="mt-3 space-y-2.5 text-[14px] text-[#574F46]">
                {NAV_LINKS.map((link) => (
                  <li key={`footer-${link.label}`}>
                    <a
                      href={link.href}
                      className="transition-colors hover:text-[#C86D51] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C86D51]"
                    >
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            {/* Get Started links */}
            <div className="md:col-span-3">
              <h3 className="font-sans text-[14px] font-semibold text-[#1E1B18]">Get Started</h3>
              <ul className="mt-3 space-y-2.5 text-[14px] text-[#574F46]">
                <li>
                  <button
                    type="button"
                    onClick={() => openAuth('signup')}
                    className="transition-colors hover:text-[#C86D51] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C86D51]"
                  >
                    Sign Up
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => openAuth('login')}
                    className="transition-colors hover:text-[#C86D51] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C86D51]"
                  >
                    Log in
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setDemoOpen(true)}
                    className="transition-colors hover:text-[#C86D51] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C86D51]"
                  >
                    Watch Demo
                  </button>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-10 flex flex-col items-center justify-between gap-2 border-t border-[#E2D9CE] pt-6 text-[13px] text-[#6A6157] sm:flex-row">
            <p>© 2026 MindMitra</p>
            <p>Take a breath. Take your time.</p>
          </div>
        </div>
      </footer>

      {/* Modals */}
      <AuthModal
        isOpen={authModal.open}
        mode={authModal.mode}
        googlePrefillUser={needsProfileCompletion ? firebaseUser : null}
        onClose={() => setAuthModal((prev) => ({ ...prev, open: false }))}
        onSwitchMode={(mode) => setAuthModal({ open: true, mode })}
        onProfileReady={handleProfileReady}
        onContinueAfterSignup={handleContinueAfterSignup}
      />

      <AccountModal
        isOpen={accountOpen}
        profile={userProfile}
        onClose={() => setAccountOpen(false)}
        onSignOut={handleSignOut}
        onProfileUpdated={(updated) => setUserProfile(updated)}
      />

      <DemoModal
        isOpen={demoOpen}
        onClose={() => setDemoOpen(false)}
        onGetStarted={() => openAuth('signup')}
      />
    </div>
  );
}
