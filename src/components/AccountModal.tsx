import React, { useEffect, useState } from 'react';
import { Check, Copy, LogOut, X } from 'lucide-react';
import { LotusMark } from './LotusMark';
import { getInitials } from '../lib/security';
import type { UserProfile } from '../types/user';

interface AccountModalProps {
  isOpen: boolean;
  profile: UserProfile | null;
  onClose: () => void;
  onSignOut: () => void;
}

export function AccountModal({ isOpen, profile, onClose, onSignOut }: AccountModalProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !profile) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(profile.mindMitraId);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#2C251E]/35 px-4 py-6 backdrop-blur-[3px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-modal-title"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-md rounded-2xl border border-white/65 bg-[#F8F3EC]/85 p-7 shadow-[0_24px_60px_rgba(30,27,24,0.2)] backdrop-blur-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close account modal"
          className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full text-[#5C544C] hover:bg-white/60 hover:text-[#1E1B18]"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="flex flex-col items-center text-center">
          <div className="relative mb-3">
            <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-full border-2 border-white bg-[#EDE5DA] text-xl font-semibold text-[#5C544C] shadow-sm">
              {profile.photoUrl ? (
                <img
                  src={profile.photoUrl}
                  alt={profile.fullName}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                <span>{getInitials(profile.fullName)}</span>
              )}
            </div>
            <span className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full bg-white p-0.5 shadow-sm ring-1 ring-[#E4DBD0]">
              <LotusMark className="h-full w-full" />
            </span>
          </div>

          <h2 id="account-modal-title" className="font-serif text-2xl font-medium text-[#1E1B18]">
            {profile.fullName}
          </h2>
          <p className="text-sm text-[#665E55]">{profile.email}</p>
        </div>

        {/* Personalized ID Card */}
        <div className="mt-5 flex items-center justify-between gap-3 rounded-xl border border-[#C86D51]/35 bg-white/75 px-4 py-3">
          <div>
            <p className="text-[11px] font-medium text-[#736A60]">Personalized MindMitra ID</p>
            <p className="font-mono text-base font-semibold tracking-wider text-[#1E1B18] tabular-nums">
              {profile.mindMitraId}
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#D8CFC3] bg-[#F8F3EC] px-3 py-1.5 text-xs font-medium text-[#2A241E] transition-colors hover:border-[#C86D51] hover:text-[#C86D51]"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#4E684F]" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>

        <dl className="mt-4 divide-y divide-[#E4DBD0] rounded-xl border border-[#DFD6CB]/85 bg-white/60 text-sm">
          <div className="flex justify-between px-4 py-2.5">
            <dt className="text-[#736A60]">Phone</dt>
            <dd className="font-medium text-[#1E1B18]">{profile.phone}</dd>
          </div>
          <div className="flex justify-between px-4 py-2.5">
            <dt className="text-[#736A60]">Age</dt>
            <dd className="font-medium text-[#1E1B18] tabular-nums">{profile.age}</dd>
          </div>
          <div className="flex justify-between px-4 py-2.5">
            <dt className="text-[#736A60]">Gender</dt>
            <dd className="font-medium text-[#1E1B18]">{profile.gender}</dd>
          </div>
          <div className="px-4 py-2.5">
            <dt className="text-xs text-[#736A60]">Recovery Question</dt>
            <dd className="mt-0.5 text-[#1E1B18]">{profile.securityQuestion}</dd>
          </div>
        </dl>

        <button
          type="button"
          onClick={onSignOut}
          className="mt-5 flex w-full items-center justify-center gap-2 rounded-full border border-[#D8CFC3] bg-white/80 px-5 py-2.5 text-sm font-medium text-[#2A241E] transition-colors hover:border-[#C86D51] hover:text-[#B35A3F]"
        >
          <LogOut className="h-4 w-4" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );
}
