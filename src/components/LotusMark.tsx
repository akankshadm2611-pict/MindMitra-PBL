import React from 'react';

interface LotusMarkProps {
  className?: string;
}

const LOGO_SRC = '/assets/aistudio/image_a78209bb.png';

/**
 * Displays the MindMitra brand logo image cleanly cropped to its head-and-hands
 * emblem so it pairs naturally beside the wordmark without duplicate text.
 */
export function LotusMark({ className = 'h-9 w-9' }: LotusMarkProps) {
  return (
    <span
      className={`relative inline-block overflow-hidden rounded-xl bg-transparent ${className}`}
      aria-hidden="true"
    >
      <img
        src={LOGO_SRC}
        alt=""
        referrerPolicy="no-referrer"
        className="pointer-events-none absolute left-1/2 top-0 h-[235%] w-[235%] max-w-none -translate-x-1/2 -translate-y-[22%] select-none mix-blend-multiply"
      />
    </span>
  );
}
