import React, { useEffect, useState } from 'react';
import {
  X,
  ChevronLeft,
  ChevronRight,
  Play,
  Pause,
  AudioWaveform,
  ClipboardCheck,
  BarChart3,
  HeartHandshake,
} from 'lucide-react';

interface DemoModalProps {
  isOpen: boolean;
  onClose: () => void;
  onGetStarted: () => void;
}

const DEMO_SLIDES = [
  {
    id: 'mood-analysis',
    title: 'Mood Analysis (Video / Audio)',
    description:
      'Analyzes your expressions, voice, and responses to gently reflect how you are feeling day to day.',
    image: '/src/assets/images/mindmitra_step_checkin_1798006403329.jpg',
    icon: AudioWaveform,
  },
  {
    id: 'personalized-checkins',
    title: 'Personalized Check-ins',
    description:
      'Quick, thoughtful check-ins tailored to track your mood, stress and overall mental well-being.',
    image: '/src/assets/images/mindmitra_step_journal_1798006404050.jpg',
    icon: ClipboardCheck,
  },
  {
    id: 'wellness-reports',
    title: 'Wellness Reports (Daily • Weekly • Monthly)',
    description:
      'Clear daily, weekly, and monthly wellness reports to help you understand your mind over time.',
    image: '/src/assets/images/mindmitra_hero_window_1798006401635.jpg',
    icon: BarChart3,
  },
  {
    id: 'self-care',
    title: 'Self-care Recommendations',
    description:
      'Calm, practical self-care recommendations shaped around your check-ins and wellness patterns.',
    image: '/src/assets/images/mindmitra_step_meditate_1798006405303.jpg',
    icon: HeartHandshake,
  },
];

export function DemoModal({ isOpen, onClose, onGetStarted }: DemoModalProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);

  useEffect(() => {
    if (!isOpen) return;
    setActiveIndex(0);
    setIsPlaying(true);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      if (event.key === 'ArrowRight') {
        setActiveIndex((prev) => (prev + 1) % DEMO_SLIDES.length);
      }
      if (event.key === 'ArrowLeft') {
        setActiveIndex((prev) => (prev - 1 + DEMO_SLIDES.length) % DEMO_SLIDES.length);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen || !isPlaying) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % DEMO_SLIDES.length);
    }, 3600);
    return () => window.clearInterval(timer);
  }, [isOpen, isPlaying]);

  if (!isOpen) return null;

  const current = DEMO_SLIDES[activeIndex];
  const Icon = current.icon;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#2C251E]/32 px-4 py-6 backdrop-blur-[3px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="demo-modal-title"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl overflow-hidden rounded-2xl border border-white/65 bg-[#F8F3EC]/80 shadow-[0_24px_60px_rgba(30,27,24,0.2)] backdrop-blur-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#E2D9CE]/70 bg-[#FAF6F1]/65 px-6 py-4">
          <h2 id="demo-modal-title" className="font-serif text-xl font-medium text-[#1E1B18]">
            MindMitra Walkthrough
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close demo"
            className="flex h-9 w-9 items-center justify-center rounded-full text-[#5C544C] transition-colors hover:bg-white/60 hover:text-[#1E1B18] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C86D51]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#EFE9DF]/70">
          <img
            src={current.image}
            alt={current.title}
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover object-center transition-opacity duration-300"
          />
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#1E1B18]/78 via-[#1E1B18]/32 to-transparent p-6 text-white">
            <div className="mb-1.5 flex items-center gap-2 text-sm font-medium text-[#F5EFE9]">
              <Icon className="h-4 w-4 shrink-0" />
              <span className="tabular-nums">
                {activeIndex + 1} / {DEMO_SLIDES.length}
              </span>
            </div>
            <h3 className="font-serif text-xl font-medium sm:text-2xl">{current.title}</h3>
            <p className="mt-1 max-w-xl text-sm leading-relaxed text-white/90">{current.description}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#E2D9CE]/70 bg-[#FAF6F1]/65 px-6 py-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveIndex((prev) => (prev - 1 + DEMO_SLIDES.length) % DEMO_SLIDES.length)}
              aria-label="Previous feature"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-[#D8CFC3]/85 bg-white/70 text-[#1E1B18] backdrop-blur-sm transition-colors hover:border-[#C86D51] hover:bg-white hover:text-[#C86D51]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setIsPlaying((prev) => !prev)}
              aria-label={isPlaying ? 'Pause walkthrough' : 'Play walkthrough'}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-[#D8CFC3]/85 bg-white/70 text-[#1E1B18] backdrop-blur-sm transition-colors hover:border-[#C86D51] hover:bg-white hover:text-[#C86D51]"
            >
              {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => setActiveIndex((prev) => (prev + 1) % DEMO_SLIDES.length)}
              aria-label="Next feature"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-[#D8CFC3]/85 bg-white/70 text-[#1E1B18] backdrop-blur-sm transition-colors hover:border-[#C86D51] hover:bg-white hover:text-[#C86D51]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="flex items-center gap-1.5" role="tablist" aria-label="Demo steps">
            {DEMO_SLIDES.map((slide, idx) => (
              <button
                key={slide.id}
                type="button"
                role="tab"
                aria-selected={idx === activeIndex}
                aria-label={slide.title}
                onClick={() => {
                  setActiveIndex(idx);
                  setIsPlaying(false);
                }}
                className={`h-2 rounded-full transition-all ${
                  idx === activeIndex ? 'w-6 bg-[#C86D51]' : 'w-2 bg-[#CFC6BA] hover:bg-[#B4A798]'
                }`}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              onClose();
              onGetStarted();
            }}
            className="whitespace-nowrap rounded-full bg-[#C86D51]/92 px-5 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#B35A3F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C86D51]"
          >
            Get Started
          </button>
        </div>
      </div>
    </div>
  );
}
