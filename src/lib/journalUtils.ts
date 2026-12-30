import type {
  JournalBlock,
  JournalFontFamily,
  JournalPage,
  JournalTextSpan,
  PaperStyle,
} from '../types/journal';

export const PAPER_STYLE_OPTIONS: {
  id: PaperStyle;
  label: string;
  description: string;
}[] = [
  { id: 'lined', label: 'Lined', description: 'Classic ruled diary lines' },
  { id: 'grid', label: 'Square Boxed', description: 'Soft graph grid squares' },
  { id: 'plain', label: 'Plain', description: 'Clean blank sheet' },
  { id: 'dotted', label: 'Dotted', description: 'Subtle dot-grid paper' },
  { id: 'cornell', label: 'Cornell', description: 'Margin cue & summary layout' },
];

export const FONT_FAMILY_OPTIONS: { id: JournalFontFamily; label: string; css: string }[] = [
  { id: 'handwriting', label: 'Handwritten', css: '"Patrick Hand", cursive, sans-serif' },
  { id: 'script', label: 'Script', css: '"Caveat", cursive, sans-serif' },
  { id: 'sans', label: 'Clean Sans', css: '"DM Sans", system-ui, sans-serif' },
  { id: 'serif', label: 'Classic Serif', css: '"Lora", Georgia, serif' },
  { id: 'mono', label: 'Typewriter', css: 'ui-monospace, SFMono-Regular, Menlo, monospace' },
];

export const FONT_SIZE_OPTIONS = [13, 15, 17, 20, 24, 28] as const;

export const TEXT_COLOR_OPTIONS = [
  { label: 'Charcoal Ink', value: '#26211D' },
  { label: 'Deep Forest', value: '#2F4D34' },
  { label: 'Terracotta', value: '#B4553A' },
  { label: 'Midnight Blue', value: '#284569' },
  { label: 'Muted Plum', value: '#5C4380' },
  { label: 'Warm Sepia', value: '#6E4E37' },
  { label: 'Slate Grey', value: '#596069' },
] as const;

export const HIGHLIGHT_COLOR_OPTIONS = [
  { label: 'None', value: '' },
  { label: 'Butter', value: '#FBF1B8' },
  { label: 'Sage Mist', value: '#DCEBD9' },
  { label: 'Blush', value: '#FADEE0' },
  { label: 'Lavender', value: '#EAE2F7' },
  { label: 'Sky', value: '#DDECF9' },
] as const;

export function getFontCss(family?: JournalFontFamily): string {
  return (
    FONT_FAMILY_OPTIONS.find((item) => item.id === family)?.css ||
    FONT_FAMILY_OPTIONS[0].css
  );
}

export function getPaperBackgroundStyle(style: PaperStyle): React.CSSProperties {
  switch (style) {
    case 'lined':
      return {
        backgroundColor: '#FFFDF9',
        backgroundImage: 'repeating-linear-gradient(to bottom, transparent 0px, transparent 31px, #EAE2D7 32px)',
        backgroundPosition: '0 8px',
      };
    case 'grid':
      return {
        backgroundColor: '#FFFDF9',
        backgroundImage:
          'linear-gradient(to right, #EDE6DC 1px, transparent 1px), linear-gradient(to bottom, #EDE6DC 1px, transparent 1px)',
        backgroundSize: '26px 26px',
      };
    case 'dotted':
      return {
        backgroundColor: '#FFFDF9',
        backgroundImage: 'radial-gradient(#CFC4B6 1.15px, transparent 1.15px)',
        backgroundSize: '22px 22px',
      };
    case 'cornell':
      return {
        backgroundColor: '#FFFDF9',
        backgroundImage:
          'linear-gradient(to right, transparent 0, transparent 138px, #E3B8AC 138px, #E3B8AC 139.5px, transparent 139.5px), repeating-linear-gradient(to bottom, transparent 0px, transparent 31px, #ECE4DA 32px)',
      };
    case 'plain':
    default:
      return {
        backgroundColor: '#FFFDF9',
      };
  }
}

export function createBlankBlock(type: JournalBlock['type'] = 'paragraph'): JournalBlock {
  return {
    id: `blk_${crypto.randomUUID().slice(0, 8)}`,
    type,
    align: 'left',
    spans: [{ text: '', fontFamily: 'handwriting', fontSize: 17, color: '#26211D' }],
  };
}

export function createBlankPage(paperStyle: PaperStyle = 'lined'): JournalPage {
  return {
    id: `pg_${crypto.randomUUID().slice(0, 8)}`,
    paperStyle,
    blocks: [createBlankBlock()],
    media: [],
  };
}

export function extractPlainText(pages: JournalPage[]): string {
  const parts: string[] = [];
  pages.forEach((page) => {
    page.blocks.forEach((block) => {
      const text = block.spans.map((s) => s.text).join('').trim();
      if (text) parts.push(text);
    });
    if (page.cueNote?.trim()) parts.push(page.cueNote.trim());
    if (page.summaryNote?.trim()) parts.push(page.summaryNote.trim());
  });
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

/**
 * Analyzes journal text locally (no external API) to choose the corner mood emoji.
 */
export function analyzeJournalMood(
  title: string,
  pages: JournalPage[],
): { emoji: string; label: string } {
  const text = `${title} ${extractPlainText(pages)}`.toLowerCase();
  if (!text || text.length < 3) {
    return { emoji: '📝', label: 'New entry' };
  }

  const lexicons: { label: string; emoji: string; words: string[]; weight?: number }[] = [
    {
      label: 'Joyful',
      emoji: '😄',
      words: [
        'thrilled',
        'ecstatic',
        'amazing',
        'wonderful',
        'fantastic',
        'best day',
        'celebrate',
        'yay',
        'overjoyed',
        'delighted',
        'breathtaking',
      ],
      weight: 1.4,
    },
    {
      label: 'Happy',
      emoji: '😊',
      words: [
        'happy',
        'good',
        'great',
        'smile',
        'smiling',
        'laughed',
        'laugh',
        'fun',
        'nice',
        'bright',
        'beautiful',
        'excited',
        'joy',
        'glad',
        'awesome',
        'proud',
        'win',
        'passed',
        'enjoyed',
      ],
    },
    {
      label: 'Grateful',
      emoji: '🥰',
      words: [
        'grateful',
        'thankful',
        'blessed',
        'appreciate',
        'loved',
        'love',
        'family',
        'friends',
        'warm',
        'kind',
        'hug',
        'cherish',
        'lucky',
      ],
    },
    {
      label: 'Calm',
      emoji: '😌',
      words: [
        'calm',
        'peaceful',
        'quiet',
        'relaxed',
        'rest',
        'coffee',
        'tea',
        'cozy',
        'morning',
        'reflection',
        'breathe',
        'meditated',
        'gentle',
        'steady',
        'content',
        'simple',
        'read',
        'book',
        'walk',
        'sunset',
      ],
    },
    {
      label: 'Sad',
      emoji: '😔',
      words: [
        'sad',
        'cry',
        'cried',
        'crying',
        'lonely',
        'alone',
        'miss',
        'missing',
        'hurt',
        'heartbroken',
        'empty',
        'down',
        'depressed',
        'hopeless',
        'grief',
        'tears',
        'disappointed',
      ],
      weight: 1.3,
    },
    {
      label: 'Anxious',
      emoji: '😰',
      words: [
        'anxious',
        'anxiety',
        'worried',
        'worry',
        'nervous',
        'scared',
        'afraid',
        'fear',
        'panic',
        'overthinking',
        'uneasy',
        'uncertain',
        'restless',
        'dread',
      ],
      weight: 1.3,
    },
    {
      label: 'Stressed',
      emoji: '😫',
      words: [
        'stressed',
        'stress',
        'overwhelmed',
        'pressure',
        'deadline',
        'exam',
        'exams',
        'too much',
        'busy',
        'burnout',
        'exhausted',
        'chaos',
        'panic',
      ],
      weight: 1.25,
    },
    {
      label: 'Frustrated',
      emoji: '😤',
      words: [
        'angry',
        'mad',
        'annoyed',
        'irritated',
        'frustrated',
        'unfair',
        'hate',
        'argument',
        'fought',
        'upset',
        'ugh',
      ],
      weight: 1.25,
    },
    {
      label: 'Tired',
      emoji: '😴',
      words: [
        'tired',
        'sleepy',
        'exhausted',
        'drained',
        'fatigued',
        'nap',
        'no sleep',
        'insomnia',
        'weary',
      ],
    },
  ];

  // Negation flip helper for simple phrases like "not happy"
  const scores: Record<string, { score: number; emoji: string }> = {};
  lexicons.forEach((group) => {
    const w = group.weight ?? 1;
    let total = 0;
    group.words.forEach((word) => {
      const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(`\\b${escaped}\\b`, 'g');
      const matches = text.match(regex);
      if (matches) {
        matches.forEach(() => {
          const negRegex = new RegExp(`\\b(not|never|no|hardly|wasn't|isn't|don't|didn't)\\s+${escaped}\\b`);
          if (negRegex.test(text)) {
            if (group.label === 'Happy' || group.label === 'Joyful' || group.label === 'Calm') {
              scores.Sad = {
                score: (scores.Sad?.score || 0) + 1.2,
                emoji: '😔',
              };
            }
          } else {
            total += w;
          }
        });
      }
    });
    if (total > 0) {
      scores[group.label] = {
        score: (scores[group.label]?.score || 0) + total,
        emoji: group.emoji,
      };
    }
  });

  let bestLabel = 'Reflective';
  let bestEmoji = '😐';
  let bestScore = 0;
  Object.entries(scores).forEach(([label, entry]) => {
    if (entry.score > bestScore) {
      bestScore = entry.score;
      bestLabel = label;
      bestEmoji = entry.emoji;
    }
  });

  if (bestScore === 0) {
    return { emoji: '🙂', label: 'Reflective' };
  }
  return { emoji: bestEmoji, label: bestLabel };
}

/**
 * Compresses an uploaded diary image client-side so it fits safely inside Firestore.
 */
export function compressDiaryImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) {
      reject(new Error('Please choose a JPG, PNG, WebP, or GIF image.'));
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      reject(new Error('Image must be smaller than 10 MB.'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const maxDim = 680;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height / width) * maxDim);
            width = maxDim;
          } else {
            width = Math.round((width / height) * maxDim);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas is unavailable in this browser.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);

        let quality = 0.72;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        // Keep each image compact (< 110 KB) so multi-image diaries stay far below 1MB Firestore cap
        while (dataUrl.length > 110000 && quality > 0.35) {
          quality -= 0.1;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }
        if (dataUrl.length > 140000) {
          const small = document.createElement('canvas');
          small.width = Math.round(width * 0.7);
          small.height = Math.round(height * 0.7);
          small.getContext('2d')?.drawImage(canvas, 0, 0, small.width, small.height);
          dataUrl = small.toDataURL('image/jpeg', 0.62);
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

// ---- Lightweight IndexedDB helper for local diary video persistence ----
const VIDEO_DB_NAME = 'mindmitra_journal_media';
const VIDEO_STORE = 'videos';

function openVideoDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(VIDEO_DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(VIDEO_STORE)) {
        req.result.createObjectStore(VIDEO_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveLocalVideoBlob(key: string, blob: Blob): Promise<void> {
  const db = await openVideoDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(VIDEO_STORE, 'readwrite');
    tx.objectStore(VIDEO_STORE).put(blob, key);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export async function getLocalVideoBlob(key: string): Promise<Blob | null> {
  try {
    const db = await openVideoDb();
    return new Promise((resolve) => {
      const tx = db.transaction(VIDEO_STORE, 'readonly');
      const req = tx.objectStore(VIDEO_STORE).get(key);
      req.onsuccess = () => {
        db.close();
        resolve((req.result as Blob) || null);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    });
  } catch {
    return null;
  }
}

export async function deleteLocalVideoBlob(key: string): Promise<void> {
  try {
    const db = await openVideoDb();
    return new Promise((resolve) => {
      const tx = db.transaction(VIDEO_STORE, 'readwrite');
      tx.objectStore(VIDEO_STORE).delete(key);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    });
  } catch {
    // Non-blocking cleanup
  }
}

export function sanitizeSpans(spans: JournalTextSpan[]): JournalTextSpan[] {
  if (!spans || spans.length === 0) {
    return [{ text: '', fontFamily: 'handwriting', fontSize: 17, color: '#26211D' }];
  }
  const merged: JournalTextSpan[] = [];
  spans.forEach((span) => {
    const clean: JournalTextSpan = {
      text: span.text,
      ...(span.bold ? { bold: true } : {}),
      ...(span.italic ? { italic: true } : {}),
      ...(span.underline ? { underline: true } : {}),
      ...(span.strike ? { strike: true } : {}),
      ...(span.color ? { color: span.color } : {}),
      ...(span.highlight ? { highlight: span.highlight } : {}),
      ...(span.fontSize ? { fontSize: span.fontSize } : {}),
      ...(span.fontFamily ? { fontFamily: span.fontFamily } : {}),
    };
    const prev = merged[merged.length - 1];
    if (
      prev &&
      prev.bold === clean.bold &&
      prev.italic === clean.italic &&
      prev.underline === clean.underline &&
      prev.strike === clean.strike &&
      prev.color === clean.color &&
      prev.highlight === clean.highlight &&
      prev.fontSize === clean.fontSize &&
      prev.fontFamily === clean.fontFamily
    ) {
      prev.text += clean.text;
    } else {
      merged.push(clean);
    }
  });
  return merged;
}

export function formatJournalCardDate(dateKey: string): string {
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateKey;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

export function buildFirestoreSafePages(pages: JournalPage[]): JournalPage[] {
  return pages.map((page) => ({
    id: page.id,
    paperStyle: page.paperStyle,
    blocks: page.blocks.map((block) => ({
      id: block.id,
      type: block.type,
      align: block.align,
      spans: sanitizeSpans(block.spans),
    })),
    media: page.media.map((m) => ({
      id: m.id,
      kind: m.kind,
      name: m.name.slice(0, 120),
      mimeType: m.mimeType.slice(0, 60),
      ...(m.dataUrl ? { dataUrl: m.dataUrl } : {}),
      ...(m.localMediaId ? { localMediaId: m.localMediaId } : {}),
      ...(typeof m.durationSec === 'number' ? { durationSec: m.durationSec } : {}),
    })),
    ...(page.cueNote ? { cueNote: page.cueNote.slice(0, 1000) } : {}),
    ...(page.summaryNote ? { summaryNote: page.summaryNote.slice(0, 1000) } : {}),
  }));
}
