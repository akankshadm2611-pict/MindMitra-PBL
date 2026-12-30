import type { Timestamp } from 'firebase/firestore';

export type PaperStyle = 'lined' | 'grid' | 'plain' | 'dotted' | 'cornell';

export type JournalFontFamily = 'handwriting' | 'script' | 'sans' | 'serif' | 'mono';

export type TextAlignOption = 'left' | 'center' | 'right';

export interface JournalMediaItem {
  id: string;
  kind: 'image' | 'video';
  name: string;
  mimeType: string;
  /** Compact compressed JPEG data URL stored in Firestore for images (<= 90KB). */
  dataUrl?: string;
  /** Local IndexedDB key for video blobs so videos play back on this device without exceeding Firestore's 1MB limit. */
  localMediaId?: string;
  durationSec?: number;
}

export interface JournalTextSpan {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  color?: string;
  highlight?: string;
  fontSize?: number; // px (12..32)
  fontFamily?: JournalFontFamily;
}

export interface JournalBlock {
  id: string;
  type: 'paragraph' | 'bullet' | 'number' | 'heading';
  align: TextAlignOption;
  spans: JournalTextSpan[];
}

export interface JournalPage {
  id: string;
  paperStyle: PaperStyle;
  blocks: JournalBlock[];
  media: JournalMediaItem[];
  /** Optional Cornell margin note (used when paperStyle === 'cornell'). */
  cueNote?: string;
  /** Optional Cornell bottom summary. */
  summaryNote?: string;
}

export interface JournalEntryRecord {
  uid: string;
  entryId: string;
  dateKey: string; // YYYY-MM-DD
  title: string;
  pages: JournalPage[];
  moodEmoji: string;
  moodLabel: string;
  plainPreview: string;
  createdAt?: Timestamp | number;
  updatedAt?: Timestamp | number;
}
