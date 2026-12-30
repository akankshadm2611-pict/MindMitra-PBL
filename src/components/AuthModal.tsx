import React, { useEffect, useRef, useState } from 'react';
import {
  EmailAuthProvider,
  createUserWithEmailAndPassword,
  linkWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Loader2,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { LotusMark } from './LotusMark';
import {
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
} from '../lib/firebase';
import {
  ALLOWED_GENDERS,
  EMAIL_REGEX,
  GenderOption,
  MENTAL_HISTORY_OPTIONS,
  MINDMITRA_ID_REGEX,
  MentalHistoryOption,
  PHONE_REGEX,
  SECURITY_QUESTIONS,
  VALIDATION_LIMITS,
  compressImageToDataUrl,
  generateMindMitraId,
  generateSaltHex,
  getInitials,
  hashSecurityAnswer,
  isSafePhotoUrl,
  safeCompareHex,
} from '../lib/security';
import type { AuthProviderKind, MemberIdLookup, UserProfile } from '../types/user';

export type AuthMode = 'login' | 'signup' | 'forgot';

interface AuthModalProps {
  isOpen: boolean;
  mode: AuthMode;
  googlePrefillUser?: User | null;
  onClose: () => void;
  onSwitchMode: (mode: AuthMode) => void;
  onProfileReady: (profile: UserProfile, meta?: { isNewSignup?: boolean }) => void;
  onContinueAfterSignup?: (profile: UserProfile) => void;
}

const STEP_LABELS = ['Basic Info', 'About You', 'Security', 'Review'] as const;

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!domain) return '***';
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

function mapFirebaseAuthError(error: unknown): string {
  const code = (error as { code?: string })?.code || '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid credentials. Please check your Email/MindMitra ID and password.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try logging in instead.';
    case 'auth/weak-password':
      return 'Please choose a stronger password (at least 8 characters).';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Google sign-in was cancelled. You can try again anytime.';
    case 'auth/popup-blocked':
      return 'Popup was blocked by the browser. Please allow popups for this site and try again.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not yet enabled in Firebase Console. You can enable it under Authentication → Sign-in method, or use Continue with Google.';
    default:
      return error instanceof Error
        ? error.message.replace(/^Firebase:\s*/i, '')
        : 'Something went wrong. Please try again.';
  }
}

export function AuthModal({
  isOpen,
  mode,
  googlePrefillUser = null,
  onClose,
  onSwitchMode,
  onProfileReady,
  onContinueAfterSignup,
}: AuthModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Login state
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  // Multi-step Signup state (1..4, 5 = success screen)
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [age, setAge] = useState('');
  const [gender, setGender] = useState<GenderOption | ''>('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [personalHistory, setPersonalHistory] = useState<MentalHistoryOption[]>([]);
  const [personalHistoryNote, setPersonalHistoryNote] = useState('');
  const [familyHistory, setFamilyHistory] = useState<MentalHistoryOption[]>([]);
  const [familyHistoryNote, setFamilyHistoryNote] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [selectedQuestion, setSelectedQuestion] = useState<string>(SECURITY_QUESTIONS[0]);
  const [customQuestion, setCustomQuestion] = useState('');
  const [securityAnswer, setSecurityAnswer] = useState('');
  const [createdProfile, setCreatedProfile] = useState<UserProfile | null>(null);
  const [copiedId, setCopiedId] = useState(false);

  // Forgot Password state
  const [forgotTab, setForgotTab] = useState<'question' | 'email'>('question');
  const [recoveryMemberId, setRecoveryMemberId] = useState('');
  const [recoveryRecord, setRecoveryRecord] = useState<MemberIdLookup | null>(null);
  const [recoveryAnswer, setRecoveryAnswer] = useState('');
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [recoverySentTo, setRecoverySentTo] = useState('');

  // Shared feedback
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setBusy(false);
    setGoogleBusy(false);

    if (mode === 'signup' && googlePrefillUser) {
      setGoogleUser(googlePrefillUser);
      setFullName((prev) => prev || googlePrefillUser.displayName || '');
      setEmail(googlePrefillUser.email || '');
      if (googlePrefillUser.photoURL && isSafePhotoUrl(googlePrefillUser.photoURL)) {
        setPhotoUrl((prev) => prev || googlePrefillUser.photoURL || '');
      }
      setStep(1);
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, mode, googlePrefillUser, onClose]);

  if (!isOpen) return null;

  const isGoogleSignup = Boolean(googleUser);
  const resolvedQuestion =
    selectedQuestion === 'Custom question' ? customQuestion.trim() : selectedQuestion;

  const resetAll = () => {
    setLoginIdentifier('');
    setLoginPassword('');
    setShowLoginPassword(false);
    setStep(1);
    setGoogleUser(null);
    setFullName('');
    setEmail('');
    setPhone('');
    setAge('');
    setGender('');
    setPhotoUrl('');
    setPersonalHistory([]);
    setPersonalHistoryNote('');
    setFamilyHistory([]);
    setFamilyHistoryNote('');
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setSelectedQuestion(SECURITY_QUESTIONS[0]);
    setCustomQuestion('');
    setSecurityAnswer('');
    setCreatedProfile(null);
    setCopiedId(false);
    setForgotTab('question');
    setRecoveryMemberId('');
    setRecoveryRecord(null);
    setRecoveryAnswer('');
    setRecoveryEmail('');
    setRecoverySentTo('');
    setError('');
    setBusy(false);
    setGoogleBusy(false);
  };

  const handleClose = () => {
    resetAll();
    onClose();
  };

  const switchModeClean = (nextMode: AuthMode) => {
    setError('');
    setRecoverySentTo('');
    setRecoveryRecord(null);
    if (nextMode === 'signup' && step === 5) {
      resetAll();
    }
    onSwitchMode(nextMode);
  };

  // --- Google Sign-In (works in both Log in & Sign Up to prefill Google details) ---
  const handleGoogleSignIn = async () => {
    setError('');
    setGoogleBusy(true);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const user = result.user;

      const userRef = doc(db, 'users', user.uid);
      let snap;
      try {
        snap = await getDoc(userRef);
      } catch (fsErr) {
        handleFirestoreError(fsErr, OperationType.GET, `users/${user.uid}`);
      }

      if (snap && snap.exists()) {
        const profile = snap.data() as UserProfile;
        onProfileReady(profile, { isNewSignup: false });
        handleClose();
        return;
      }

      // New Google user -> half-fill fields from Google and continue wizard
      setGoogleUser(user);
      setFullName(user.displayName || '');
      setEmail((user.email || '').toLowerCase());
      if (user.photoURL && isSafePhotoUrl(user.photoURL)) {
        setPhotoUrl(user.photoURL);
      }
      setStep(1);
      onSwitchMode('signup');
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setGoogleBusy(false);
    }
  };

  // --- Log in using Email OR Personalized MindMitra ID ---
  const handleLoginSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');

    const rawId = loginIdentifier.trim();
    if (!rawId) {
      setError('Please enter your Email / Gmail or MindMitra ID.');
      return;
    }
    if (!loginPassword) {
      setError('Please enter your password.');
      return;
    }

    setBusy(true);
    try {
      let emailToUse = rawId.toLowerCase();
      const upperCandidate = rawId.toUpperCase();

      if (MINDMITRA_ID_REGEX.test(upperCandidate)) {
        let lookupSnap;
        try {
          lookupSnap = await getDoc(doc(db, 'memberIds', upperCandidate));
        } catch (fsErr) {
          handleFirestoreError(fsErr, OperationType.GET, `memberIds/${upperCandidate}`);
        }
        if (!lookupSnap || !lookupSnap.exists()) {
          setError('No account found with that MindMitra ID.');
          setBusy(false);
          return;
        }
        const lookupData = lookupSnap.data() as MemberIdLookup;
        emailToUse = lookupData.email;
      } else if (!EMAIL_REGEX.test(emailToUse)) {
        setError('Enter a valid email or MindMitra ID (example: MM-AK-7F3K9P).');
        setBusy(false);
        return;
      }

      const cred = await signInWithEmailAndPassword(auth, emailToUse, loginPassword);
      let profileSnap;
      try {
        profileSnap = await getDoc(doc(db, 'users', cred.user.uid));
      } catch (fsErr) {
        handleFirestoreError(fsErr, OperationType.GET, `users/${cred.user.uid}`);
      }

      if (profileSnap && profileSnap.exists()) {
        onProfileReady(profileSnap.data() as UserProfile, { isNewSignup: false });
        handleClose();
      } else {
        // Signed into Auth but profile incomplete -> guide to complete wizard
        setGoogleUser(cred.user);
        setFullName(cred.user.displayName || '');
        setEmail((cred.user.email || '').toLowerCase());
        setStep(1);
        onSwitchMode('signup');
      }
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  // --- Avatar Upload ---
  const handlePhotoUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setError('');
    try {
      const compressed = await compressImageToDataUrl(file);
      setPhotoUrl(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not process image.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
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
  };

  // --- Strict Step Validation Gates ---
  const validateStep1 = (): boolean => {
    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim().toLowerCase();
    const trimmedPhone = phone.trim();

    if (
      trimmedName.length < VALIDATION_LIMITS.fullNameMin ||
      trimmedName.length > VALIDATION_LIMITS.fullNameMax
    ) {
      setError('Please enter your full name (2 to 80 characters).');
      return false;
    }
    if (
      !EMAIL_REGEX.test(trimmedEmail) ||
      trimmedEmail.length > VALIDATION_LIMITS.emailMax
    ) {
      setError('Please enter a valid Email or Gmail address.');
      return false;
    }
    if (!PHONE_REGEX.test(trimmedPhone)) {
      setError('Please enter a valid phone number (7 to 15 digits).');
      return false;
    }
    return true;
  };

  const validateStep2 = (): boolean => {
    const numericAge = Number(age);
    if (
      !Number.isInteger(numericAge) ||
      numericAge < VALIDATION_LIMITS.ageMin ||
      numericAge > VALIDATION_LIMITS.ageMax
    ) {
      setError(
        `Please enter a valid age between ${VALIDATION_LIMITS.ageMin} and ${VALIDATION_LIMITS.ageMax}.`,
      );
      return false;
    }
    if (!gender || !ALLOWED_GENDERS.includes(gender)) {
      setError('Please select your gender to continue.');
      return false;
    }
    if (photoUrl && !isSafePhotoUrl(photoUrl)) {
      setError('Profile picture must be a valid image file or secure HTTPS URL.');
      return false;
    }
    return true;
  };

  const validateStep3 = (): boolean => {
    const wantsPassword = !isGoogleSignup || password.length > 0 || confirmPassword.length > 0;
    if (wantsPassword) {
      if (password.length < VALIDATION_LIMITS.passwordMin) {
        setError(`Password must be at least ${VALIDATION_LIMITS.passwordMin} characters long.`);
        return false;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match. Please re-enter them.');
        return false;
      }
    }

    if (
      resolvedQuestion.length < VALIDATION_LIMITS.questionMin ||
      resolvedQuestion.length > VALIDATION_LIMITS.questionMax
    ) {
      setError('Please choose or write a recovery question (at least 5 characters).');
      return false;
    }
    const cleanAnswer = securityAnswer.trim();
    if (
      cleanAnswer.length < VALIDATION_LIMITS.answerMin ||
      cleanAnswer.length > VALIDATION_LIMITS.answerMax
    ) {
      setError('Please provide an answer to your recovery question (at least 2 characters).');
      return false;
    }
    return true;
  };

  const handleNextStep = () => {
    setError('');
    if (step === 1 && validateStep1()) setStep(2);
    else if (step === 2 && validateStep2()) setStep(3);
    else if (step === 3 && validateStep3()) setStep(4);
  };

  // --- Final Sign Up Confirmation (Atomic Firestore writeBatch + Generated ID) ---
  const handleConfirmSignup = async () => {
    setError('');
    if (!validateStep1()) {
      setStep(1);
      return;
    }
    if (!validateStep2()) {
      setStep(2);
      return;
    }
    if (!validateStep3()) {
      setStep(3);
      return;
    }

    setBusy(true);
    try {
      const normalizedEmail = email.trim().toLowerCase();
      const trimmedName = fullName.trim();
      const trimmedPhone = phone.trim();
      const numericAge = Number(age);

      let activeUser = googleUser;
      let providerKind: AuthProviderKind = 'password';

      if (activeUser) {
        providerKind = 'google';
        if (password.length >= VALIDATION_LIMITS.passwordMin) {
          try {
            const cred = EmailAuthProvider.credential(normalizedEmail, password);
            await linkWithCredential(activeUser, cred);
            providerKind = 'google+password';
          } catch (linkErr) {
            const code = (linkErr as { code?: string })?.code || '';
            if (code === 'auth/provider-already-linked') {
              providerKind = 'google+password';
            } else if (code === 'auth/operation-not-allowed') {
              // Keep Google auth working smoothly even if Email/Password isn't enabled yet
              providerKind = 'google';
            } else {
              throw linkErr;
            }
          }
        }
        if (activeUser.displayName !== trimmedName) {
          await updateProfile(activeUser, { displayName: trimmedName });
        }
      } else {
        const userCred = await createUserWithEmailAndPassword(auth, normalizedEmail, password);
        activeUser = userCred.user;
        await updateProfile(activeUser, { displayName: trimmedName });
        void sendEmailVerification(activeUser).catch(() => {});
      }

      // Generate collision-free personalized MindMitra ID
      let mindMitraId = generateMindMitraId(trimmedName);
      for (let attempt = 0; attempt < 3; attempt += 1) {
        const existingLookup = await getDoc(doc(db, 'memberIds', mindMitraId));
        if (!existingLookup.exists()) break;
        mindMitraId = generateMindMitraId(trimmedName);
      }

      // Hash recovery answer client-side with random salt (never stored in plain text)
      const securityAnswerSalt = generateSaltHex(16);
      const securityAnswerHash = await hashSecurityAnswer(securityAnswer, securityAnswerSalt);

      const cleanPersonalNote = personalHistoryNote.trim().slice(0, VALIDATION_LIMITS.historyNoteMax);
      const cleanFamilyNote = familyHistoryNote.trim().slice(0, VALIDATION_LIMITS.historyNoteMax);

      const userPayload: Record<string, unknown> = {
        uid: activeUser.uid,
        mindMitraId,
        fullName: trimmedName,
        email: normalizedEmail,
        phone: trimmedPhone,
        age: numericAge,
        gender: gender as GenderOption,
        authProvider: providerKind,
        securityQuestion: resolvedQuestion,
        securityAnswerSalt,
        securityAnswerHash,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (photoUrl) {
        userPayload.photoUrl = photoUrl;
      }
      if (personalHistory.length > 0) {
        userPayload.personalHistory = personalHistory;
      }
      if (cleanPersonalNote) {
        userPayload.personalHistoryNote = cleanPersonalNote;
      }
      if (familyHistory.length > 0) {
        userPayload.familyHistory = familyHistory;
      }
      if (cleanFamilyNote) {
        userPayload.familyHistoryNote = cleanFamilyNote;
      }

      const lookupPayload = {
        uid: activeUser.uid,
        mindMitraId,
        email: normalizedEmail,
        securityQuestion: resolvedQuestion,
        securityAnswerSalt,
        securityAnswerHash,
        createdAt: serverTimestamp(),
      };

      const batch = writeBatch(db);
      batch.set(doc(db, 'users', activeUser.uid), userPayload);
      batch.set(doc(db, 'memberIds', mindMitraId), lookupPayload);

      try {
        await batch.commit();
      } catch (fsErr) {
        handleFirestoreError(fsErr, OperationType.WRITE, `users/${activeUser.uid}`);
      }

      const localProfile: UserProfile = {
        uid: activeUser.uid,
        mindMitraId,
        fullName: trimmedName,
        email: normalizedEmail,
        phone: trimmedPhone,
        age: numericAge,
        gender: gender as GenderOption,
        ...(photoUrl ? { photoUrl } : {}),
        ...(personalHistory.length > 0 ? { personalHistory } : {}),
        ...(cleanPersonalNote ? { personalHistoryNote: cleanPersonalNote } : {}),
        ...(familyHistory.length > 0 ? { familyHistory } : {}),
        ...(cleanFamilyNote ? { familyHistoryNote: cleanFamilyNote } : {}),
        authProvider: providerKind,
        securityQuestion: resolvedQuestion,
        securityAnswerSalt,
        securityAnswerHash,
      };

      setCreatedProfile(localProfile);
      onProfileReady(localProfile, { isNewSignup: true });
      setStep(5);
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  // --- Forgot Password via Bonus Security Question ---
  const handleLookupRecoveryId = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    const candidate = recoveryMemberId.trim().toUpperCase();
    if (!MINDMITRA_ID_REGEX.test(candidate)) {
      setError('Enter a valid MindMitra ID (example: MM-AK-7F3K9P).');
      return;
    }

    setBusy(true);
    try {
      let snap;
      try {
        snap = await getDoc(doc(db, 'memberIds', candidate));
      } catch (fsErr) {
        handleFirestoreError(fsErr, OperationType.GET, `memberIds/${candidate}`);
      }
      if (!snap || !snap.exists()) {
        setError('We could not find an account with that MindMitra ID.');
        return;
      }
      setRecoveryRecord(snap.data() as MemberIdLookup);
      setRecoveryAnswer('');
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyRecoveryAnswer = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    if (!recoveryRecord) return;
    if (recoveryAnswer.trim().length < 2) {
      setError('Please enter your answer.');
      return;
    }

    setBusy(true);
    try {
      const candidateHash = await hashSecurityAnswer(
        recoveryAnswer,
        recoveryRecord.securityAnswerSalt,
      );
      if (!safeCompareHex(candidateHash, recoveryRecord.securityAnswerHash)) {
        setError('That answer did not match our records. Please try again.');
        setBusy(false);
        return;
      }
      await sendPasswordResetEmail(auth, recoveryRecord.email);
      setRecoverySentTo(maskEmail(recoveryRecord.email));
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  // --- Forgot Password via Direct Email Link ---
  const handleDirectEmailReset = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    const cleanEmail = recoveryEmail.trim().toLowerCase();
    if (!EMAIL_REGEX.test(cleanEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    setBusy(true);
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      setRecoverySentTo(maskEmail(cleanEmail));
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCopyId = async () => {
    if (!createdProfile) return;
    try {
      await navigator.clipboard.writeText(createdProfile.mindMitraId);
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 2000);
    } catch {
      setCopiedId(false);
    }
  };

  const passwordStrength =
    password.length === 0
      ? 0
      : password.length < 8
        ? 1
        : /[A-Z]/.test(password) && /[0-9]/.test(password) && password.length >= 10
          ? 3
          : 2;

  const inputClass =
    'w-full rounded-lg border border-[#D8CFC3]/85 bg-white/65 px-3.5 py-2.5 text-sm text-[#1E1B18] placeholder-[#82786D] backdrop-blur-sm transition-colors focus:border-[#C86D51] focus:bg-white/90 focus:outline-none focus:ring-2 focus:ring-[#C86D51]/20 disabled:cursor-not-allowed disabled:bg-[#EFEAE2]/70 disabled:text-[#665E55]';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#2C251E]/35 px-4 py-6 backdrop-blur-[3px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={handleClose}
    >
      <div
        className="relative max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-white/65 bg-[#F8F3EC]/84 p-6 shadow-[0_24px_60px_rgba(30,27,24,0.2)] backdrop-blur-xl sm:p-8"
        onClick={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          onClick={handleClose}
          aria-label="Close dialog"
          className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full text-[#5C544C] transition-colors hover:bg-white/60 hover:text-[#1E1B18] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C86D51]"
        >
          <X className="h-5 w-5" />
        </button>

        {/* Modal Header */}
        <div className="mb-5 flex flex-col items-center text-center">
          <LotusMark className="mb-2.5 h-11 w-11" />
          <h2 id="auth-modal-title" className="font-serif text-2xl font-medium text-[#1E1B18]">
            {mode === 'login' && 'Log in to MindMitra'}
            {mode === 'forgot' && 'Recover Your Account'}
            {mode === 'signup' && step < 5 && 'Create Your Account'}
            {mode === 'signup' && step === 5 && 'Welcome to MindMitra'}
          </h2>
          {mode === 'login' && (
            <p className="mt-1 text-sm text-[#574F46]">
              Sign in with your Email, MindMitra ID, or Google account.
            </p>
          )}
          {mode === 'forgot' && (
            <p className="mt-1 text-sm text-[#574F46]">
              Answer your personal recovery question or request a reset link.
            </p>
          )}
          {mode === 'signup' && step < 5 && (
            <p className="mt-1 text-sm text-[#574F46]">
              Step {step} of 4 · {STEP_LABELS[step - 1]}
            </p>
          )}
        </div>

        {/* Signup Step Progress Bar */}
        {mode === 'signup' && step < 5 && (
          <div className="mb-6 flex items-center gap-2" aria-label="Signup progress">
            {STEP_LABELS.map((label, idx) => {
              const stepNum = idx + 1;
              const isDone = step > stepNum;
              const isCurrent = step === stepNum;
              return (
                <div key={label} className="flex flex-1 flex-col gap-1.5">
                  <div
                    className={`h-1.5 w-full rounded-full transition-colors ${
                      isDone ? 'bg-[#5C755D]' : isCurrent ? 'bg-[#C86D51]' : 'bg-[#DDD4C9]'
                    }`}
                  />
                  <span
                    className={`text-center text-[11px] font-medium ${
                      isCurrent
                        ? 'text-[#1E1B18]'
                        : isDone
                          ? 'text-[#4E684F]'
                          : 'text-[#847A6F]'
                    }`}
                  >
                    {label}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {/* ==================== LOGIN VIEW ==================== */}
        {mode === 'login' && (
          <div className="space-y-4">
            <button
              type="button"
              disabled={googleBusy || busy}
              onClick={handleGoogleSignIn}
              className="flex w-full items-center justify-center gap-2.5 rounded-full border border-[#D8CFC3]/90 bg-white/80 px-5 py-2.5 text-sm font-medium text-[#1E1B18] shadow-sm transition-colors hover:border-[#C86D51]/60 hover:bg-white disabled:opacity-60"
            >
              {googleBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <GoogleIcon />}
              <span>Continue with Google</span>
            </button>

            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-[#DCD3C7]" />
              <span className="mx-3 shrink-0 text-xs text-[#736A60]">
                or use Email / MindMitra ID
              </span>
              <div className="flex-grow border-t border-[#DCD3C7]" />
            </div>

            <form onSubmit={handleLoginSubmit} noValidate className="space-y-4">
              <div>
                <label
                  htmlFor="login-identifier"
                  className="mb-1.5 block text-sm font-medium text-[#2A241E]"
                >
                  Email / Gmail or MindMitra ID
                </label>
                <input
                  id="login-identifier"
                  type="text"
                  autoComplete="username"
                  value={loginIdentifier}
                  onChange={(event) => setLoginIdentifier(event.target.value)}
                  placeholder="you@gmail.com or MM-AK-7F3K9P"
                  className={inputClass}
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label
                    htmlFor="login-password"
                    className="block text-sm font-medium text-[#2A241E]"
                  >
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => switchModeClean('forgot')}
                    className="text-xs font-medium text-[#B85C41] underline-offset-2 hover:text-[#9C4931] hover:underline"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showLoginPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={loginPassword}
                    onChange={(event) => setLoginPassword(event.target.value)}
                    placeholder="Enter your password"
                    className={`${inputClass} pr-10`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPassword((prev) => !prev)}
                    aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#6A6157] hover:text-[#1E1B18]"
                  >
                    {showLoginPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <p className="rounded-lg bg-[#C86D51]/10 px-3 py-2 text-sm text-[#9F3D22]" role="alert">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={busy || googleBusy}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-[#C86D51]/95 px-6 py-3 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#B35A3F] disabled:opacity-60"
              >
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Log in</span>
              </button>
            </form>

            <p className="pt-1 text-center text-sm text-[#574F46]">
              New to MindMitra?{' '}
              <button
                type="button"
                onClick={() => switchModeClean('signup')}
                className="font-medium text-[#B85C41] underline-offset-2 hover:text-[#9C4931] hover:underline"
              >
                Sign Up
              </button>
            </p>
          </div>
        )}

        {/* ==================== FORGOT PASSWORD VIEW ==================== */}
        {mode === 'forgot' && (
          <div className="space-y-4">
            {recoverySentTo ? (
              <div className="flex flex-col items-center py-3 text-center">
                <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#5C755D]/15 text-[#4E684F]">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
                <h3 className="font-serif text-xl font-medium text-[#1E1B18]">Reset link sent</h3>
                <p className="mt-2 max-w-sm text-sm leading-relaxed text-[#4F4841]">
                  We sent a secure password reset link to <span className="font-medium">{recoverySentTo}</span>.
                  Please check your inbox and follow the instructions to choose a new password.
                </p>
                <button
                  type="button"
                  onClick={() => switchModeClean('login')}
                  className="mt-6 w-full rounded-full bg-[#C86D51] px-6 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#B35A3F]"
                >
                  Back to Log in
                </button>
              </div>
            ) : (
              <>
                <div className="flex rounded-xl border border-[#DFD6CB] bg-white/55 p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setForgotTab('question');
                      setError('');
                    }}
                    className={`flex-1 rounded-lg px-3 py-2 text-xs font-medium transition-colors sm:text-sm ${
                      forgotTab === 'question'
                        ? 'bg-[#C86D51] text-white shadow-sm'
                        : 'text-[#574F46] hover:text-[#1E1B18]'
                    }`}
                  >
                    Bonus Question
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setForgotTab('email');
                      setError('');
                    }}
                    className={`flex-1 rounded-lg px-3 py-2 text-xs font-medium transition-colors sm:text-sm ${
                      forgotTab === 'email'
                        ? 'bg-[#C86D51] text-white shadow-sm'
                        : 'text-[#574F46] hover:text-[#1E1B18]'
                    }`}
                  >
                    Email Reset Link
                  </button>
                </div>

                {forgotTab === 'question' && !recoveryRecord && (
                  <form onSubmit={handleLookupRecoveryId} noValidate className="space-y-4">
                    <div>
                      <label
                        htmlFor="recovery-member-id"
                        className="mb-1.5 block text-sm font-medium text-[#2A241E]"
                      >
                        Your Personalized MindMitra ID
                      </label>
                      <input
                        id="recovery-member-id"
                        type="text"
                        value={recoveryMemberId}
                        onChange={(event) => setRecoveryMemberId(event.target.value.toUpperCase())}
                        placeholder="MM-AK-7F3K9P"
                        className={`${inputClass} font-mono tracking-wide uppercase`}
                      />
                    </div>
                    {error && (
                      <p className="rounded-lg bg-[#C86D51]/10 px-3 py-2 text-sm text-[#9F3D22]" role="alert">
                        {error}
                      </p>
                    )}
                    <button
                      type="submit"
                      disabled={busy}
                      className="flex w-full items-center justify-center gap-2 rounded-full bg-[#C86D51] px-6 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#B35A3F] disabled:opacity-60"
                    >
                      {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                      <span>Find Recovery Question</span>
                    </button>
                  </form>
                )}

                {forgotTab === 'question' && recoveryRecord && (
                  <form onSubmit={handleVerifyRecoveryAnswer} noValidate className="space-y-4">
                    <div className="rounded-xl border border-[#DFD6CB] bg-white/60 p-4">
                      <p className="text-xs font-medium text-[#6A6157]">
                        Account: {recoveryRecord.mindMitraId}
                      </p>
                      <p className="mt-1.5 font-serif text-base font-medium text-[#1E1B18]">
                        {recoveryRecord.securityQuestion}
                      </p>
                    </div>
                    <div>
                      <label
                        htmlFor="recovery-answer"
                        className="mb-1.5 block text-sm font-medium text-[#2A241E]"
                      >
                        Your Answer
                      </label>
                      <input
                        id="recovery-answer"
                        type="text"
                        value={recoveryAnswer}
                        onChange={(event) => setRecoveryAnswer(event.target.value)}
                        placeholder="Enter your answer"
                        className={inputClass}
                      />
                    </div>
                    {error && (
                      <p className="rounded-lg bg-[#C86D51]/10 px-3 py-2 text-sm text-[#9F3D22]" role="alert">
                        {error}
                      </p>
                    )}
                    <div className="flex gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          setRecoveryRecord(null);
                          setRecoveryAnswer('');
                          setError('');
                        }}
                        className="rounded-full border border-[#D8CFC3] bg-white/70 px-4 py-2.5 text-sm font-medium text-[#2A241E] hover:bg-white"
                      >
                        Change ID
                      </button>
                      <button
                        type="submit"
                        disabled={busy}
                        className="flex flex-1 items-center justify-center gap-2 rounded-full bg-[#C86D51] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#B35A3F] disabled:opacity-60"
                      >
                        {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                        <span>Verify &amp; Send Reset Link</span>
                      </button>
                    </div>
                  </form>
                )}

                {forgotTab === 'email' && (
                  <form onSubmit={handleDirectEmailReset} noValidate className="space-y-4">
                    <div>
                      <label
                        htmlFor="recovery-email"
                        className="mb-1.5 block text-sm font-medium text-[#2A241E]"
                      >
                        Registered Email / Gmail
                      </label>
                      <input
                        id="recovery-email"
                        type="email"
                        autoComplete="email"
                        value={recoveryEmail}
                        onChange={(event) => setRecoveryEmail(event.target.value)}
                        placeholder="you@gmail.com"
                        className={inputClass}
                      />
                    </div>
                    {error && (
                      <p className="rounded-lg bg-[#C86D51]/10 px-3 py-2 text-sm text-[#9F3D22]" role="alert">
                        {error}
                      </p>
                    )}
                    <button
                      type="submit"
                      disabled={busy}
                      className="flex w-full items-center justify-center gap-2 rounded-full bg-[#C86D51] px-6 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#B35A3F] disabled:opacity-60"
                    >
                      {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                      <span>Send Reset Link</span>
                    </button>
                  </form>
                )}

                <button
                  type="button"
                  onClick={() => switchModeClean('login')}
                  className="mx-auto flex items-center gap-1.5 pt-1 text-sm font-medium text-[#5C544C] hover:text-[#1E1B18]"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>Back to Log in</span>
                </button>
              </>
            )}
          </div>
        )}

        {/* ==================== MULTI-STEP SIGNUP ==================== */}
        {mode === 'signup' && step === 1 && (
          <div className="space-y-4">
            {isGoogleSignup ? (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-[#5C755D]/30 bg-[#5C755D]/10 px-3.5 py-2.5 text-xs text-[#3F5640]">
                <div className="flex items-center gap-2 truncate">
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                  <span className="truncate">
                    Connected with Google ({email})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setGoogleUser(null);
                    setEmail('');
                  }}
                  className="shrink-0 font-medium underline underline-offset-2 hover:text-[#2A3B2B]"
                >
                  Change
                </button>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  disabled={googleBusy || busy}
                  onClick={handleGoogleSignIn}
                  className="flex w-full items-center justify-center gap-2.5 rounded-full border border-[#D8CFC3]/90 bg-white/80 px-5 py-2.5 text-sm font-medium text-[#1E1B18] shadow-sm transition-colors hover:border-[#C86D51]/60 hover:bg-white disabled:opacity-60"
                >
                  {googleBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <GoogleIcon />}
                  <span>Sign up with Google (auto-fill details)</span>
                </button>

                <div className="relative flex items-center py-0.5">
                  <div className="flex-grow border-t border-[#DCD3C7]" />
                  <span className="mx-3 shrink-0 text-xs text-[#736A60]">or enter manually</span>
                  <div className="flex-grow border-t border-[#DCD3C7]" />
                </div>
              </>
            )}

            <div>
              <label htmlFor="su-name" className="mb-1.5 block text-sm font-medium text-[#2A241E]">
                Full Name <span className="text-[#C86D51]">*</span>
              </label>
              <input
                id="su-name"
                type="text"
                autoComplete="name"
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
                placeholder="Enter your full name"
                maxLength={VALIDATION_LIMITS.fullNameMax}
                className={inputClass}
              />
            </div>

            <div>
              <label htmlFor="su-email" className="mb-1.5 block text-sm font-medium text-[#2A241E]">
                Email / Gmail <span className="text-[#C86D51]">*</span>
              </label>
              <input
                id="su-email"
                type="email"
                autoComplete="email"
                disabled={isGoogleSignup}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@gmail.com"
                maxLength={VALIDATION_LIMITS.emailMax}
                className={inputClass}
              />
            </div>

            <div>
              <label htmlFor="su-phone" className="mb-1.5 block text-sm font-medium text-[#2A241E]">
                Phone Number <span className="text-[#C86D51]">*</span>
              </label>
              <input
                id="su-phone"
                type="tel"
                autoComplete="tel"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                placeholder="+91 98765 43210"
                maxLength={VALIDATION_LIMITS.phoneMax}
                className={inputClass}
              />
            </div>

            {error && (
              <p className="rounded-lg bg-[#C86D51]/10 px-3 py-2 text-sm text-[#9F3D22]" role="alert">
                {error}
              </p>
            )}

            <button
              type="button"
              onClick={handleNextStep}
              className="mt-1 flex w-full items-center justify-center gap-2 rounded-full bg-[#C86D51] px-6 py-3 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#B35A3F]"
            >
              <span>Continue to Step 2</span>
              <ArrowRight className="h-4 w-4" />
            </button>

            <p className="pt-1 text-center text-sm text-[#574F46]">
              Already have an account?{' '}
              <button
                type="button"
                onClick={() => switchModeClean('login')}
                className="font-medium text-[#B85C41] underline-offset-2 hover:text-[#9C4931] hover:underline"
              >
                Log in
              </button>
            </p>
          </div>
        )}

        {mode === 'signup' && step === 2 && (
          <div className="space-y-4">
            {/* Optional Profile Picture */}
            <div className="flex items-center gap-4 rounded-xl border border-[#DFD6CB]/80 bg-white/55 p-3.5">
              <div className="relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#D8CFC3] bg-[#EDE5DA] text-lg font-semibold text-[#5C544C]">
                {photoUrl ? (
                  <img
                    src={photoUrl}
                    alt="Profile preview"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span>{getInitials(fullName)}</span>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-[#2A241E]">
                  Profile Picture <span className="font-normal text-[#736A60]">(Optional)</span>
                </p>
                <p className="mt-0.5 text-xs text-[#6A6157]">
                  JPG, PNG, or WebP. Stored as a compact thumbnail.
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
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
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#D8CFC3] bg-white/80 px-3 py-1 text-xs font-medium text-[#2A241E] transition-colors hover:border-[#C86D51] hover:text-[#C86D51]"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    <span>{photoUrl ? 'Change photo' : 'Upload photo'}</span>
                  </button>
                  {photoUrl && (
                    <button
                      type="button"
                      onClick={() => setPhotoUrl('')}
                      className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-[#9F3D22] hover:bg-[#C86D51]/10"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>Remove</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div>
              <label htmlFor="su-age" className="mb-1.5 block text-sm font-medium text-[#2A241E]">
                Age <span className="text-[#C86D51]">*</span>
              </label>
              <input
                id="su-age"
                type="number"
                min={VALIDATION_LIMITS.ageMin}
                max={VALIDATION_LIMITS.ageMax}
                value={age}
                onChange={(event) => setAge(event.target.value)}
                placeholder="e.g. 24"
                className={inputClass}
              />
            </div>

            <div>
              <p className="mb-2 text-sm font-medium text-[#2A241E]">
                Gender <span className="text-[#C86D51]">*</span>
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                {ALLOWED_GENDERS.map((option) => {
                  const active = gender === option;
                  return (
                    <button
                      key={option}
                      type="button"
                      onClick={() => setGender(option)}
                      className={`rounded-xl border px-3 py-2.5 text-sm font-medium transition-colors ${
                        active
                          ? 'border-[#C86D51] bg-[#C86D51]/12 text-[#8E3F27]'
                          : 'border-[#D8CFC3]/85 bg-white/60 text-[#3F3933] hover:border-[#C86D51]/50 hover:bg-white/85'
                      }`}
                    >
                      {option}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Optional Personal & Family Mental Fitness History */}
            <div className="space-y-4 rounded-xl border border-[#DFD6CB]/85 bg-white/50 p-3.5">
              <div>
                <p className="text-sm font-medium text-[#2A241E]">
                  Mental Wellness Background{' '}
                  <span className="font-normal text-[#736A60]">(Optional &amp; Private)</span>
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-[#6A6157]">
                  Sharing past personal or family history helps MindMitra offer gentler, more
                  relevant insights. This is never used for diagnosis.
                </p>
              </div>

              <div>
                <p className="mb-1.5 text-xs font-medium text-[#2A241E]">
                  Have you experienced any mental health challenges in the past?
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {MENTAL_HISTORY_OPTIONS.map((option) => {
                    const active = personalHistory.includes(option);
                    return (
                      <button
                        key={`personal-${option}`}
                        type="button"
                        onClick={() => toggleHistoryOption(setPersonalHistory, option)}
                        className={`rounded-full border px-3 py-1 text-[11px] font-medium transition-colors ${
                          active
                            ? 'border-[#5C755D] bg-[#E5EFE2] text-[#2B482E]'
                            : 'border-[#D8CFC3]/85 bg-white/65 text-[#4A433B] hover:border-[#5C755D]/60'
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
                    onChange={(event) => setPersonalHistoryNote(event.target.value)}
                    placeholder="Optional brief context (max 300 chars)"
                    maxLength={VALIDATION_LIMITS.historyNoteMax}
                    className={`${inputClass} mt-2`}
                  />
                )}
              </div>

              <div className="border-t border-[#E4DBD0] pt-3">
                <p className="mb-1.5 text-xs font-medium text-[#2A241E]">
                  Has anyone in your family experienced any mental health challenges?
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {MENTAL_HISTORY_OPTIONS.map((option) => {
                    const active = familyHistory.includes(option);
                    return (
                      <button
                        key={`family-${option}`}
                        type="button"
                        onClick={() => toggleHistoryOption(setFamilyHistory, option)}
                        className={`rounded-full border px-3 py-1 text-[11px] font-medium transition-colors ${
                          active
                            ? 'border-[#8F74BC] bg-[#EFEAF8] text-[#4C3970]'
                            : 'border-[#D8CFC3]/85 bg-white/65 text-[#4A433B] hover:border-[#8F74BC]/60'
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
                    onChange={(event) => setFamilyHistoryNote(event.target.value)}
                    placeholder="Optional brief family context (max 300 chars)"
                    maxLength={VALIDATION_LIMITS.historyNoteMax}
                    className={`${inputClass} mt-2`}
                  />
                )}
              </div>
            </div>

            {error && (
              <p className="rounded-lg bg-[#C86D51]/10 px-3 py-2 text-sm text-[#9F3D22]" role="alert">
                {error}
              </p>
            )}

            <div className="flex gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setStep(1);
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[#D8CFC3] bg-white/70 px-5 py-2.5 text-sm font-medium text-[#2A241E] hover:bg-white"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Back</span>
              </button>
              <button
                type="button"
                onClick={handleNextStep}
                className="flex flex-1 items-center justify-center gap-2 rounded-full bg-[#C86D51] px-6 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#B35A3F]"
              >
                <span>Continue to Step 3</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {mode === 'signup' && step === 3 && (
          <div className="space-y-4">
            {isGoogleSignup && (
              <p className="rounded-xl border border-[#5C755D]/25 bg-[#5C755D]/10 px-3.5 py-2.5 text-xs leading-relaxed text-[#3F5640]">
                Signed in with Google. Adding a password below is optional—or you can keep using
                Google and simply set your personal recovery question.
              </p>
            )}

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label htmlFor="su-password" className="mb-1.5 block text-sm font-medium text-[#2A241E]">
                  Password {!isGoogleSignup && <span className="text-[#C86D51]">*</span>}
                </label>
                <div className="relative">
                  <input
                    id="su-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder={isGoogleSignup ? 'Optional' : 'Min 8 characters'}
                    className={`${inputClass} pr-9`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[#6A6157] hover:text-[#1E1B18]"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="su-confirm-password"
                  className="mb-1.5 block text-sm font-medium text-[#2A241E]"
                >
                  Confirm Password {!isGoogleSignup && <span className="text-[#C86D51]">*</span>}
                </label>
                <input
                  id="su-confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  placeholder="Re-enter password"
                  className={inputClass}
                />
              </div>
            </div>

            {password.length > 0 && (
              <div className="flex items-center gap-2">
                <div className="flex flex-1 gap-1">
                  {[1, 2, 3].map((level) => (
                    <div
                      key={level}
                      className={`h-1 flex-1 rounded-full ${
                        passwordStrength >= level
                          ? passwordStrength === 1
                            ? 'bg-[#C86D51]'
                            : passwordStrength === 2
                              ? 'bg-[#D69D5C]'
                              : 'bg-[#5C755D]'
                          : 'bg-[#DDD4C9]'
                      }`}
                    />
                  ))}
                </div>
                <span className="text-xs text-[#665E55]">
                  {passwordStrength === 1 ? 'Weak' : passwordStrength === 2 ? 'Good' : 'Strong'}
                </span>
              </div>
            )}

            <div className="border-t border-[#E0D7CC] pt-3.5">
              <label
                htmlFor="su-question"
                className="mb-1.5 block text-sm font-medium text-[#2A241E]"
              >
                Bonus Recovery Question <span className="text-[#C86D51]">*</span>
              </label>
              <select
                id="su-question"
                value={selectedQuestion}
                onChange={(event) => setSelectedQuestion(event.target.value)}
                className={inputClass}
              >
                {SECURITY_QUESTIONS.map((q) => (
                  <option key={q} value={q}>
                    {q}
                  </option>
                ))}
              </select>
            </div>

            {selectedQuestion === 'Custom question' && (
              <div>
                <label
                  htmlFor="su-custom-q"
                  className="mb-1.5 block text-sm font-medium text-[#2A241E]"
                >
                  Write Your Own Question <span className="text-[#C86D51]">*</span>
                </label>
                <input
                  id="su-custom-q"
                  type="text"
                  value={customQuestion}
                  onChange={(event) => setCustomQuestion(event.target.value)}
                  placeholder="e.g. What was my favorite childhood snack?"
                  maxLength={VALIDATION_LIMITS.questionMax}
                  className={inputClass}
                />
              </div>
            )}

            <div>
              <label htmlFor="su-answer" className="mb-1.5 block text-sm font-medium text-[#2A241E]">
                Your Answer <span className="text-[#C86D51]">*</span>
              </label>
              <input
                id="su-answer"
                type="text"
                value={securityAnswer}
                onChange={(event) => setSecurityAnswer(event.target.value)}
                placeholder="Used only to verify your identity if you forget your password"
                maxLength={VALIDATION_LIMITS.answerMax}
                className={inputClass}
              />
              <p className="mt-1 text-xs text-[#6A6157]">
                Stored securely as a salted hash—never in plain text.
              </p>
            </div>

            {error && (
              <p className="rounded-lg bg-[#C86D51]/10 px-3 py-2 text-sm text-[#9F3D22]" role="alert">
                {error}
              </p>
            )}

            <div className="flex gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setStep(2);
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[#D8CFC3] bg-white/70 px-5 py-2.5 text-sm font-medium text-[#2A241E] hover:bg-white"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Back</span>
              </button>
              <button
                type="button"
                onClick={handleNextStep}
                className="flex flex-1 items-center justify-center gap-2 rounded-full bg-[#C86D51] px-6 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#B35A3F]"
              >
                <span>Review Your Details</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {mode === 'signup' && step === 4 && (
          <div className="space-y-3.5">
            <div className="flex items-center gap-3.5 rounded-xl border border-[#DFD6CB]/90 bg-white/65 p-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#D8CFC3] bg-[#EDE5DA] text-sm font-semibold text-[#5C544C]">
                {photoUrl ? (
                  <img
                    src={photoUrl}
                    alt={fullName}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span>{getInitials(fullName)}</span>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-serif text-base font-medium text-[#1E1B18]">
                  {fullName}
                </p>
                <p className="truncate text-xs text-[#665E55]">
                  {email} · {phone}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setStep(1);
                }}
                className="text-xs font-medium text-[#B85C41] underline-offset-2 hover:underline"
              >
                Edit
              </button>
            </div>

            <div className="flex items-start justify-between gap-3 rounded-xl border border-[#DFD6CB]/90 bg-white/65 p-3.5 text-sm">
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#736A60]">Personal Details</p>
                <p className="mt-0.5 text-[#1E1B18]">
                  Age {age} · {gender}
                </p>
                <p className="mt-1 text-xs text-[#574F46]">
                  Past history:{' '}
                  {personalHistory.length > 0 ? personalHistory.join(', ') : 'Not specified'}
                </p>
                <p className="text-xs text-[#574F46]">
                  Family history:{' '}
                  {familyHistory.length > 0 ? familyHistory.join(', ') : 'Not specified'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setStep(2);
                }}
                className="shrink-0 text-xs font-medium text-[#B85C41] underline-offset-2 hover:underline"
              >
                Edit
              </button>
            </div>

            <div className="flex items-start justify-between gap-3 rounded-xl border border-[#DFD6CB]/90 bg-white/65 p-3.5 text-sm">
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#736A60]">Security &amp; Recovery</p>
                <p className="mt-0.5 text-[#1E1B18]">
                  Sign-in:{' '}
                  {isGoogleSignup
                    ? password
                      ? 'Google + Password'
                      : 'Google Account'
                    : 'Email & Password'}
                </p>
                <p className="mt-1 truncate text-xs text-[#574F46]">{resolvedQuestion}</p>
                <p className="text-xs text-[#736A60]">Answer: ••••••</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setStep(3);
                }}
                className="shrink-0 text-xs font-medium text-[#B85C41] underline-offset-2 hover:underline"
              >
                Edit
              </button>
            </div>

            <p className="rounded-lg bg-[#5C755D]/10 px-3.5 py-2 text-xs text-[#3F5640]">
              When you confirm, MindMitra will generate a unique personalized ID you can use alongside
              your email to log in next time.
            </p>

            {error && (
              <p className="rounded-lg bg-[#C86D51]/10 px-3 py-2 text-sm text-[#9F3D22]" role="alert">
                {error}
              </p>
            )}

            <div className="flex gap-3 pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setError('');
                  setStep(3);
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[#D8CFC3] bg-white/70 px-5 py-2.5 text-sm font-medium text-[#2A241E] hover:bg-white disabled:opacity-60"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Back</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleConfirmSignup}
                className="flex flex-1 items-center justify-center gap-2 rounded-full bg-[#C86D51] px-6 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#B35A3F] disabled:opacity-60"
              >
                {busy ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Creating account…</span>
                  </>
                ) : (
                  <>
                    <Check className="h-4 w-4" />
                    <span>Confirm &amp; Create Account</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {/* ==================== SIGNUP SUCCESS WITH GENERATED ID ==================== */}
        {mode === 'signup' && step === 5 && createdProfile && (
          <div className="flex flex-col items-center py-2 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#5C755D]/15 text-[#4E684F]">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <p className="max-w-sm text-sm text-[#4F4841]">
              Your account is saved and ready, <span className="font-medium">{createdProfile.fullName}</span>.
              Save your personalized MindMitra ID below to log in anytime:
            </p>

            <div className="mt-4 flex w-full items-center justify-between gap-3 rounded-xl border border-[#C86D51]/35 bg-white/80 px-4 py-3">
              <div className="text-left">
                <p className="text-[11px] font-medium text-[#736A60]">Personalized MindMitra ID</p>
                <p className="font-mono text-lg font-semibold tracking-wider text-[#1E1B18] tabular-nums">
                  {createdProfile.mindMitraId}
                </p>
              </div>
              <button
                type="button"
                onClick={handleCopyId}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#D8CFC3] bg-[#F8F3EC] px-3.5 py-1.5 text-xs font-medium text-[#2A241E] transition-colors hover:border-[#C86D51] hover:text-[#C86D51]"
              >
                {copiedId ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#4E684F]" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy ID</span>
                  </>
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                const profileToStart = createdProfile;
                handleClose();
                if (profileToStart && onContinueAfterSignup) {
                  onContinueAfterSignup(profileToStart);
                }
              }}
              className="mt-6 w-full rounded-full bg-[#C86D51] px-6 py-3 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#B35A3F]"
            >
              Continue to Daily Check-in
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
