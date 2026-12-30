import React, { useEffect, useRef, useState } from 'react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { Camera, Check, Copy, Loader2, LogOut, Trash2, X } from 'lucide-react';
import { LotusMark } from './LotusMark';
import { OperationType, db, handleFirestoreError } from '../lib/firebase';
import {
  ALLOWED_GENDERS,
  GenderOption,
  MENTAL_HISTORY_OPTIONS,
  MentalHistoryOption,
  PHONE_REGEX,
  VALIDATION_LIMITS,
  compressImageToDataUrl,
  getInitials,
  isSafePhotoUrl,
} from '../lib/security';
import type { UserProfile } from '../types/user';

interface AccountModalProps {
  isOpen: boolean;
  profile: UserProfile | null;
  onClose: () => void;
  onSignOut: () => void;
  onProfileUpdated?: (updated: UserProfile) => void;
}

export function AccountModal({
  isOpen,
  profile,
  onClose,
  onSignOut,
  onProfileUpdated,
}: AccountModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const saveTimerRef = useRef<number | null>(null);
  const hydratedUidRef = useRef<string | null>(null);

  const [copied, setCopied] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [age, setAge] = useState('');
  const [gender, setGender] = useState<GenderOption>('Prefer not to say');
  const [photoUrl, setPhotoUrl] = useState('');
  const [personalHistory, setPersonalHistory] = useState<MentalHistoryOption[]>([]);
  const [personalHistoryNote, setPersonalHistoryNote] = useState('');
  const [familyHistory, setFamilyHistory] = useState<MentalHistoryOption[]>([]);
  const [familyHistoryNote, setFamilyHistoryNote] = useState('');

  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState('');
  const [dirty, setDirty] = useState(false);

  // Hydrate editable fields when modal opens for a profile
  useEffect(() => {
    if (!isOpen || !profile) {
      hydratedUidRef.current = null;
      return;
    }
    if (hydratedUidRef.current === profile.uid) return;
    hydratedUidRef.current = profile.uid;
    setFullName(profile.fullName || '');
    setPhone(profile.phone || '');
    setAge(String(profile.age || ''));
    setGender(profile.gender || 'Prefer not to say');
    setPhotoUrl(profile.photoUrl || '');
    setPersonalHistory(profile.personalHistory || []);
    setPersonalHistoryNote(profile.personalHistoryNote || '');
    setFamilyHistory(profile.familyHistory || []);
    setFamilyHistoryNote(profile.familyHistoryNote || '');
    setSaveState('idle');
    setErrorMsg('');
    setDirty(false);
  }, [isOpen, profile]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Debounced auto-save to Firestore whenever user modifies any profile field
  useEffect(() => {
    if (!isOpen || !profile || !dirty) return;

    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }

    saveTimerRef.current = window.setTimeout(async () => {
      const trimmedName = fullName.trim();
      const trimmedPhone = phone.trim();
      const numericAge = Number(age);
      const cleanPersonalNote = personalHistoryNote.trim().slice(0, VALIDATION_LIMITS.historyNoteMax);
      const cleanFamilyNote = familyHistoryNote.trim().slice(0, VALIDATION_LIMITS.historyNoteMax);

      if (
        trimmedName.length < VALIDATION_LIMITS.fullNameMin ||
        trimmedName.length > VALIDATION_LIMITS.fullNameMax
      ) {
        setErrorMsg('Full name must be 2 to 80 characters.');
        setSaveState('error');
        return;
      }
      if (!PHONE_REGEX.test(trimmedPhone)) {
        setErrorMsg('Please enter a valid phone number.');
        setSaveState('error');
        return;
      }
      if (
        !Number.isInteger(numericAge) ||
        numericAge < VALIDATION_LIMITS.ageMin ||
        numericAge > VALIDATION_LIMITS.ageMax
      ) {
        setErrorMsg(
          `Age must be between ${VALIDATION_LIMITS.ageMin} and ${VALIDATION_LIMITS.ageMax}.`,
        );
        setSaveState('error');
        return;
      }
      if (!isSafePhotoUrl(photoUrl)) {
        setErrorMsg('Profile picture must be a valid image file or secure HTTPS URL.');
        setSaveState('error');
        return;
      }

      setErrorMsg('');
      setSaveState('saving');

      const updatePayload: Record<string, unknown> = {
        fullName: trimmedName,
        phone: trimmedPhone,
        age: numericAge,
        gender,
        photoUrl,
        personalHistory,
        personalHistoryNote: cleanPersonalNote,
        familyHistory,
        familyHistoryNote: cleanFamilyNote,
        updatedAt: serverTimestamp(),
      };

      try {
        await updateDoc(doc(db, 'users', profile.uid), updatePayload);
        const updatedProfile: UserProfile = {
          ...profile,
          fullName: trimmedName,
          phone: trimmedPhone,
          age: numericAge,
          gender,
          photoUrl,
          personalHistory,
          personalHistoryNote: cleanPersonalNote,
          familyHistory,
          familyHistoryNote: cleanFamilyNote,
        };
        onProfileUpdated?.(updatedProfile);
        setSaveState('saved');
        setDirty(false);
      } catch (err) {
        setSaveState('error');
        setErrorMsg('Could not save changes right now.');
        try {
          handleFirestoreError(err, OperationType.UPDATE, `users/${profile.uid}`);
        } catch {
          // Handled inline without disrupting the dialog
        }
      }
    }, 750);

    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, [
    isOpen,
    profile,
    dirty,
    fullName,
    phone,
    age,
    gender,
    photoUrl,
    personalHistory,
    personalHistoryNote,
    familyHistory,
    familyHistoryNote,
    onProfileUpdated,
  ]);

  if (!isOpen || !profile) return null;

  const markDirty = () => {
    setDirty(true);
    setSaveState('idle');
    setErrorMsg('');
  };

  const toggleHistoryOption = (
    setter: React.Dispatch<React.SetStateAction<MentalHistoryOption[]>>,
    option: MentalHistoryOption,
  ) => {
    setter((prev) => {
      if (option === 'None' || option === 'Prefer not to say') {
        return prev.includes(option) ? [] : [option];
      }
      const withoutExclusive = prev.filter(
        (item) => item !== 'None' && item !== 'Prefer not to say',
      );
      if (withoutExclusive.includes(option)) {
        return withoutExclusive.filter((item) => item !== option);
      }
      if (withoutExclusive.length >= 10) return withoutExclusive;
      return [...withoutExclusive, option];
    });
    markDirty();
  };

  const handlePhotoUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    try {
      const compressed = await compressImageToDataUrl(file);
      setPhotoUrl(compressed);
      markDirty();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not process image.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(profile.mindMitraId);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const inputClass =
    'w-full rounded-lg border border-[#D8CFC3]/85 bg-white/75 px-3 py-2 text-sm text-[#1E1B18] placeholder-[#82786D] transition-colors focus:border-[#C86D51] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#C86D51]/20';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#2C251E]/35 px-4 py-6 backdrop-blur-[3px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-modal-title"
      onClick={onClose}
    >
      <div
        className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-white/65 bg-[#F8F3EC]/90 p-6 shadow-[0_24px_60px_rgba(30,27,24,0.2)] backdrop-blur-xl sm:p-7"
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

        {/* Header with Avatar */}
        <div className="flex flex-col items-center text-center">
          <div className="relative mb-3">
            <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-full border-2 border-white bg-[#EDE5DA] text-xl font-semibold text-[#5C544C] shadow-sm">
              {photoUrl ? (
                <img
                  src={photoUrl}
                  alt={fullName || profile.fullName}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                <span>{getInitials(fullName || profile.fullName)}</span>
              )}
            </div>
            <span className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full bg-white p-0.5 shadow-sm ring-1 ring-[#E4DBD0]">
              <LotusMark className="h-full w-full" />
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handlePhotoUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1 rounded-full border border-[#D8CFC3] bg-white/80 px-3 py-1 text-[11px] font-medium text-[#2A241E] hover:border-[#C86D51] hover:text-[#C86D51]"
            >
              <Camera className="h-3 w-3" />
              <span>{photoUrl ? 'Change photo' : 'Upload photo'}</span>
            </button>
            {photoUrl && (
              <button
                type="button"
                onClick={() => {
                  setPhotoUrl('');
                  markDirty();
                }}
                className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium text-[#9F3D22] hover:bg-[#C86D51]/10"
              >
                <Trash2 className="h-3 w-3" />
                <span>Remove</span>
              </button>
            )}
          </div>

          <h2 id="account-modal-title" className="mt-2.5 font-serif text-2xl font-medium text-[#1E1B18]">
            {fullName || profile.fullName}
          </h2>
          <p className="text-sm text-[#665E55]">{profile.email}</p>

          {/* Subtle auto-save status */}
          <div className="mt-1.5 min-h-[18px] text-[11px] font-medium">
            {saveState === 'saving' && (
              <span className="inline-flex items-center gap-1 text-[#736A60]">
                <Loader2 className="h-3 w-3 animate-spin" />
                Saving changes…
              </span>
            )}
            {saveState === 'saved' && (
              <span className="inline-flex items-center gap-1 text-[#426644]">
                <Check className="h-3 w-3" />
                All changes saved
              </span>
            )}
            {saveState === 'idle' && (
              <span className="text-[#8A8075]">Changes save automatically</span>
            )}
          </div>
        </div>

        {/* Personalized ID Card */}
        <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-[#C86D51]/35 bg-white/75 px-4 py-3">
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

        {/* Editable Profile Fields */}
        <div className="mt-4 space-y-3 rounded-xl border border-[#DFD6CB]/85 bg-white/60 p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="acc-name" className="mb-1 block text-xs font-medium text-[#574F46]">
                Full Name
              </label>
              <input
                id="acc-name"
                type="text"
                maxLength={VALIDATION_LIMITS.fullNameMax}
                value={fullName}
                onChange={(event) => {
                  setFullName(event.target.value);
                  markDirty();
                }}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="acc-phone" className="mb-1 block text-xs font-medium text-[#574F46]">
                Phone
              </label>
              <input
                id="acc-phone"
                type="tel"
                maxLength={VALIDATION_LIMITS.phoneMax}
                value={phone}
                onChange={(event) => {
                  setPhone(event.target.value);
                  markDirty();
                }}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="acc-age" className="mb-1 block text-xs font-medium text-[#574F46]">
                Age
              </label>
              <input
                id="acc-age"
                type="number"
                min={VALIDATION_LIMITS.ageMin}
                max={VALIDATION_LIMITS.ageMax}
                value={age}
                onChange={(event) => {
                  setAge(event.target.value);
                  markDirty();
                }}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="acc-gender" className="mb-1 block text-xs font-medium text-[#574F46]">
                Gender
              </label>
              <select
                id="acc-gender"
                value={gender}
                onChange={(event) => {
                  setGender(event.target.value as GenderOption);
                  markDirty();
                }}
                className={inputClass}
              >
                {ALLOWED_GENDERS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="border-t border-[#E4DBD0] pt-3">
            <p className="text-xs font-medium text-[#574F46]">Recovery Question</p>
            <p className="mt-0.5 text-sm text-[#1E1B18]">{profile.securityQuestion}</p>
          </div>
        </div>

        {/* Editable Personal & Family Mental Fitness History */}
        <div className="mt-4 space-y-3.5 rounded-xl border border-[#DFD6CB]/85 bg-white/60 p-4">
          <div>
            <h3 className="text-sm font-semibold text-[#1E1B18]">Mental Wellness Background</h3>
            <p className="mt-0.5 text-xs text-[#6A6157]">
              Private &amp; optional. Used to tailor your daily insights and reports.
            </p>
          </div>

          <div>
            <p className="mb-1.5 text-xs font-medium text-[#4F4840]">Personal past history</p>
            <div className="flex flex-wrap gap-1.5">
              {MENTAL_HISTORY_OPTIONS.map((option) => {
                const active = personalHistory.includes(option);
                return (
                  <button
                    key={`acc-personal-${option}`}
                    type="button"
                    onClick={() => toggleHistoryOption(setPersonalHistory, option)}
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      active
                        ? 'border-[#5C755D] bg-[#E5EFE2] text-[#2B482E]'
                        : 'border-[#D8CFC3]/85 bg-white/70 text-[#4A433B] hover:border-[#5C755D]/60'
                    }`}
                  >
                    {option}
                  </button>
                );
              })}
            </div>
            {personalHistory.some((o) => o !== 'None' && o !== 'Prefer not to say') && (
              <input
                type="text"
                value={personalHistoryNote}
                onChange={(event) => {
                  setPersonalHistoryNote(event.target.value);
                  markDirty();
                }}
                placeholder="Optional note (max 300 chars)"
                maxLength={VALIDATION_LIMITS.historyNoteMax}
                className={`${inputClass} mt-2`}
              />
            )}
          </div>

          <div className="border-t border-[#E4DBD0] pt-3">
            <p className="mb-1.5 text-xs font-medium text-[#4F4840]">Family history</p>
            <div className="flex flex-wrap gap-1.5">
              {MENTAL_HISTORY_OPTIONS.map((option) => {
                const active = familyHistory.includes(option);
                return (
                  <button
                    key={`acc-family-${option}`}
                    type="button"
                    onClick={() => toggleHistoryOption(setFamilyHistory, option)}
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      active
                        ? 'border-[#8F74BC] bg-[#EFEAF8] text-[#4C3970]'
                        : 'border-[#D8CFC3]/85 bg-white/70 text-[#4A433B] hover:border-[#8F74BC]/60'
                    }`}
                  >
                    {option}
                  </button>
                );
              })}
            </div>
            {familyHistory.some((o) => o !== 'None' && o !== 'Prefer not to say') && (
              <input
                type="text"
                value={familyHistoryNote}
                onChange={(event) => {
                  setFamilyHistoryNote(event.target.value);
                  markDirty();
                }}
                placeholder="Optional family note (max 300 chars)"
                maxLength={VALIDATION_LIMITS.historyNoteMax}
                className={`${inputClass} mt-2`}
              />
            )}
          </div>
        </div>

        {errorMsg && (
          <p className="mt-3 rounded-lg bg-[#C86D51]/10 px-3 py-2 text-xs text-[#9F3D22]" role="alert">
            {errorMsg}
          </p>
        )}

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
