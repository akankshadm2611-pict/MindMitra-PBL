// Pure client-side helpers for MindMitra ID generation, salted SHA-256 recovery
// answer hashing, safe URL validation, and compact avatar resizing.

export const ALLOWED_GENDERS = ['Female', 'Male', 'Non-binary', 'Prefer not to say'] as const;
export type GenderOption = (typeof ALLOWED_GENDERS)[number];

export const MENTAL_HISTORY_OPTIONS = [
  'None',
  'Anxiety',
  'Depression',
  'Burnout / Chronic Stress',
  'PTSD / Trauma',
  'Bipolar Disorder',
  'OCD',
  'ADHD',
  'Sleep Disorder',
  'Other',
  'Prefer not to say',
] as const;
export type MentalHistoryOption = (typeof MENTAL_HISTORY_OPTIONS)[number];

export const SECURITY_QUESTIONS = [
  'What was the name of your first school?',
  'In which city were you born?',
  'What was the name of your first pet?',
  'What was your childhood nickname?',
  'What is the title of your favorite book or movie?',
  'Custom question',
] as const;

export const VALIDATION_LIMITS = {
  fullNameMin: 2,
  fullNameMax: 80,
  emailMin: 5,
  emailMax: 120,
  phoneMin: 7,
  phoneMax: 20,
  ageMin: 13,
  ageMax: 120,
  photoUrlMax: 40000,
  historyNoteMax: 300,
  questionMin: 5,
  questionMax: 140,
  answerMin: 2,
  answerMax: 100,
  passwordMin: 8,
} as const;

export const MINDMITRA_ID_REGEX = /^MM-[A-Z0-9]{2}-[A-Z0-9]{6}$/;
export const PHONE_REGEX = /^\+?[0-9\s\-()]{7,20}$/;
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const UNB_CHARS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

/**
 * Generates a unique, human-friendly MindMitra ID (e.g. MM-AK-7F3K9P) using name
 * initials plus cryptographically random unambiguous characters.
 */
export function generateMindMitraId(fullName: string): string {
  const cleanedLetters = fullName
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .padEnd(2, 'M');
  const prefix = cleanedLetters.slice(0, 2);

  const randomBytes = new Uint8Array(6);
  crypto.getRandomValues(randomBytes);
  let suffix = '';
  for (let i = 0; i < randomBytes.length; i += 1) {
    suffix += UNB_CHARS[randomBytes[i] % UNB_CHARS.length];
  }
  return `MM-${prefix}-${suffix}`;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function generateSaltHex(byteLength = 16): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

/**
 * Normalizes a recovery question answer (trimmed, lowercase, single-spaced) and
 * returns a salted SHA-256 hex digest using the browser Web Crypto API.
 */
export async function hashSecurityAnswer(answer: string, saltHex: string): Promise<string> {
  const normalized = answer.trim().toLowerCase().replace(/\s+/g, ' ');
  const data = new TextEncoder().encode(`${saltHex}:${normalized}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return bytesToHex(new Uint8Array(digest));
}

export function safeCompareHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Validates profile image URLs to allow only safe https URLs or compact image data URLs.
 */
export function isSafePhotoUrl(url: string): boolean {
  if (!url) return true;
  if (url.length > VALIDATION_LIMITS.photoUrlMax) return false;
  if (url.startsWith('https://')) return true;
  return /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(url);
}

/**
 * Resizes an uploaded avatar image file client-side to a compact 128x128 JPEG thumbnail
 * so it stores cleanly inside Firestore well below the 1MB document cap.
 */
export function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      reject(new Error('Please choose a JPG, PNG, or WebP image.'));
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      reject(new Error('Image must be smaller than 5 MB.'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('The selected file is not a valid image.'));
      img.onload = () => {
        const size = 128;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Image processing is unavailable in this browser.'));
          return;
        }
        // Center-crop square thumbnail
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

        const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
        if (dataUrl.length > VALIDATION_LIMITS.photoUrlMax) {
          reject(new Error('Compressed image is still too large. Please try another photo.'));
          return;
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'MM';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
