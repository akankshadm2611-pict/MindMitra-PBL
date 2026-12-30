import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { deleteDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowLeft,
  Bold,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Highlighter,
  Image as ImageIcon,
  Italic,
  List,
  ListOrdered,
  Loader2,
  Plus,
  Strikethrough,
  Trash2,
  Type,
  Underline,
  Video,
  X,
} from 'lucide-react';
import { OperationType, db, handleFirestoreError } from '../lib/firebase';
import {
  FONT_FAMILY_OPTIONS,
  FONT_SIZE_OPTIONS,
  HIGHLIGHT_COLOR_OPTIONS,
  PAPER_STYLE_OPTIONS,
  TEXT_COLOR_OPTIONS,
  analyzeJournalMood,
  buildFirestoreSafePages,
  compressDiaryImage,
  createBlankBlock,
  createBlankPage,
  deleteLocalVideoBlob,
  extractPlainText,
  formatJournalCardDate,
  getFontCss,
  getLocalVideoBlob,
  getPaperBackgroundStyle,
  sanitizeSpans,
  saveLocalVideoBlob,
} from '../lib/journalUtils';
import { getLocalDateKey } from '../lib/surveyData';
import type {
  JournalBlock,
  JournalEntryRecord,
  JournalFontFamily,
  JournalMediaItem,
  JournalPage,
  JournalTextSpan,
  PaperStyle,
  TextAlignOption,
} from '../types/journal';

interface JournalViewProps {
  uid: string;
  entries: JournalEntryRecord[];
  onEntriesChange: (updater: (prev: JournalEntryRecord[]) => JournalEntryRecord[]) => void;
}

const FONT_SIZE_MAP: Record<number, string> = {
  13: '1',
  15: '2',
  17: '3',
  20: '4',
  24: '5',
  28: '6',
};

const EXEC_SIZE_TO_PX: Record<string, number> = {
  '1': 13,
  '2': 15,
  '3': 17,
  '4': 20,
  '5': 24,
  '6': 28,
  '7': 32,
};

function rgbToHexIfValid(raw: string): string | undefined {
  const val = raw.trim();
  if (!val || val === 'transparent' || val === 'rgba(0, 0, 0, 0)') return undefined;
  if (/^#[0-9a-fA-F]{3,6}$/.test(val)) return val;
  const match = val.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (!match) return undefined;
  const r = Number(match[1]);
  const g = Number(match[2]);
  const b = Number(match[3]);
  return `#${[r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}

function resolveFontFamilyId(cssFamily: string): JournalFontFamily | undefined {
  const lower = cssFamily.toLowerCase();
  if (lower.includes('caveat')) return 'script';
  if (lower.includes('patrick hand')) return 'handwriting';
  if (lower.includes('lora') || lower.includes('georgia') || lower.includes('serif')) return 'serif';
  if (lower.includes('mono') || lower.includes('courier')) return 'mono';
  if (lower.includes('dm sans') || lower.includes('sans')) return 'sans';
  return undefined;
}

/**
 * Safely parses an editable DOM subtree into structured JournalTextSpan[]
 * without ever trusting or persisting raw HTML strings.
 */
function parseDomToSpans(container: HTMLElement): JournalTextSpan[] {
  const spans: JournalTextSpan[] = [];

  const walk = (node: Node, style: Omit<JournalTextSpan, 'text'>) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.textContent || '';
      if (text) spans.push({ ...style, text });
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;

    const el = node as HTMLElement;
    const tag = el.tagName.toUpperCase();
    if (tag === 'BR') {
      spans.push({ ...style, text: '\n' });
      return;
    }

    const next: Omit<JournalTextSpan, 'text'> = { ...style };
    if (tag === 'B' || tag === 'STRONG') next.bold = true;
    if (tag === 'I' || tag === 'EM') next.italic = true;
    if (tag === 'U') next.underline = true;
    if (tag === 'S' || tag === 'STRIKE' || tag === 'DEL') next.strike = true;

    if (tag === 'FONT') {
      const c = el.getAttribute('color');
      if (c) next.color = rgbToHexIfValid(c) || c;
      const sz = el.getAttribute('size');
      if (sz && EXEC_SIZE_TO_PX[sz]) next.fontSize = EXEC_SIZE_TO_PX[sz];
      const face = el.getAttribute('face');
      if (face) {
        const fam = resolveFontFamilyId(face);
        if (fam) next.fontFamily = fam;
      }
    }

    const inline = el.style;
    if (inline) {
      if (inline.fontWeight === 'bold' || Number(inline.fontWeight) >= 600) next.bold = true;
      if (inline.fontStyle === 'italic') next.italic = true;
      if (inline.textDecoration.includes('underline') || inline.textDecorationLine.includes('underline')) {
        next.underline = true;
      }
      if (inline.textDecoration.includes('line-through') || inline.textDecorationLine.includes('line-through')) {
        next.strike = true;
      }
      if (inline.color) {
        const hex = rgbToHexIfValid(inline.color);
        if (hex) next.color = hex;
      }
      if (inline.backgroundColor) {
        const hex = rgbToHexIfValid(inline.backgroundColor);
        if (hex) next.highlight = hex;
      }
      if (inline.fontSize) {
        const px = parseFloat(inline.fontSize);
        if (!Number.isNaN(px) && px >= 12 && px <= 36) next.fontSize = Math.round(px);
      }
      if (inline.fontFamily) {
        const fam = resolveFontFamilyId(inline.fontFamily);
        if (fam) next.fontFamily = fam;
      }
    }

    el.childNodes.forEach((child) => walk(child, next));

    if ((tag === 'DIV' || tag === 'P') && el.nextSibling) {
      spans.push({ ...style, text: '\n' });
    }
  };

  container.childNodes.forEach((child) => walk(child, {}));
  return sanitizeSpans(spans);
}

/**
 * Populates a contentEditable element using safe DOM node creation only (zero innerHTML).
 */
function hydrateDomFromSpans(container: HTMLElement, spans: JournalTextSpan[]) {
  while (container.firstChild) {
    container.removeChild(container.firstChild);
  }
  spans.forEach((span) => {
    const lines = (span.text || '').split('\n');
    lines.forEach((line, idx) => {
      if (idx > 0) container.appendChild(document.createElement('br'));
      if (!line) return;
      const node = document.createElement('span');
      node.textContent = line;
      if (span.bold) node.style.fontWeight = '700';
      if (span.italic) node.style.fontStyle = 'italic';
      const dec: string[] = [];
      if (span.underline) dec.push('underline');
      if (span.strike) dec.push('line-through');
      if (dec.length > 0) node.style.textDecorationLine = dec.join(' ');
      if (span.color) node.style.color = span.color;
      if (span.highlight) node.style.backgroundColor = span.highlight;
      if (span.fontSize) node.style.fontSize = `${span.fontSize}px`;
      if (span.fontFamily) node.style.fontFamily = getFontCss(span.fontFamily);
      container.appendChild(node);
    });
  });
}

function LocalVideoPreview({ localMediaId, name }: { localMediaId: string; name: string }) {
  const [url, setUrl] = useState('');
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    let active = true;
    let createdUrl = '';
    const load = async () => {
      const blob = await getLocalVideoBlob(localMediaId);
      if (!active) return;
      if (!blob) {
        setMissing(true);
        return;
      }
      createdUrl = URL.createObjectURL(blob);
      setUrl(createdUrl);
    };
    void load();
    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [localMediaId]);

  if (missing) {
    return (
      <div className="flex h-36 items-center justify-center rounded-xl border border-dashed border-[#D8CFC3] bg-[#FAF6F0] p-4 text-center text-xs text-[#736A60]">
        Video &ldquo;{name}&rdquo; was saved on another device or cleared from browser storage.
      </div>
    );
  }
  if (!url) {
    return (
      <div className="flex h-36 items-center justify-center rounded-xl bg-[#EFEAE2] text-xs text-[#736A60]">
        Loading video…
      </div>
    );
  }
  return <video controls src={url} className="max-h-72 w-full rounded-xl bg-[#1E1B18]" />;
}

interface RichBlockEditorProps {
  block: JournalBlock;
  indexInList: number;
  active: boolean;
  onFocus: () => void;
  onChangeSpans: (spans: JournalTextSpan[]) => void;
  onRegisterRef: (el: HTMLDivElement | null) => void;
  onAddBelow: () => void;
  onDeleteBlock: () => void;
  canDelete: boolean;
}

function RichBlockEditor({
  block,
  indexInList,
  active,
  onFocus,
  onChangeSpans,
  onRegisterRef,
  onAddBelow,
  onDeleteBlock,
  canDelete,
}: RichBlockEditorProps) {
  const localRef = useRef<HTMLDivElement | null>(null);
  const hydratedIdRef = useRef<string | null>(null);

  useEffect(() => {
    const el = localRef.current;
    if (!el) return;
    if (hydratedIdRef.current !== block.id) {
      hydrateDomFromSpans(el, block.spans);
      hydratedIdRef.current = block.id;
    }
  }, [block.id, block.spans]);

  const setRefs = (el: HTMLDivElement | null) => {
    localRef.current = el;
    onRegisterRef(el);
  };

  const handleInput = () => {
    if (!localRef.current) return;
    onChangeSpans(parseDomToSpans(localRef.current));
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      onAddBelow();
    }
  };

  const baseTextSize =
    block.type === 'heading' ? 'text-2xl font-semibold' : 'text-[17px] leading-[32px]';
  const alignClass =
    block.align === 'center'
      ? 'text-center'
      : block.align === 'right'
        ? 'text-right'
        : 'text-left';

  return (
    <div
      className={`group relative flex items-start gap-2 rounded-md transition-colors ${
        active ? 'bg-[#C86D51]/[0.03]' : ''
      }`}
    >
      {block.type === 'bullet' && (
        <span className="mt-1.5 select-none pl-1 text-lg leading-none text-[#574F46]">•</span>
      )}
      {block.type === 'number' && (
        <span className="mt-1.5 min-w-[20px] select-none pl-0.5 text-sm font-semibold tabular-nums text-[#574F46]">
          {indexInList}.
        </span>
      )}

      <div
        ref={setRefs}
        contentEditable
        suppressContentEditableWarning
        onFocus={onFocus}
        onInput={handleInput}
        onKeyDown={handleKeyDown}
        data-placeholder={
          block.type === 'heading'
            ? 'Section heading...'
            : 'Write your thoughts here...'
        }
        style={{ fontFamily: getFontCss('handwriting') }}
        className={`min-h-[32px] w-full flex-1 break-words px-1 py-0.5 text-[#26211D] outline-none empty:before:pointer-events-none empty:before:text-[#A89E92] empty:before:content-[attr(data-placeholder)] ${baseTextSize} ${alignClass}`}
      />

      {canDelete && (
        <button
          type="button"
          onClick={onDeleteBlock}
          title="Remove paragraph"
          aria-label="Remove paragraph"
          className="mt-1 shrink-0 rounded p-1 text-[#9D9286] opacity-0 transition-opacity hover:bg-[#C86D51]/10 hover:text-[#B44A2D] group-hover:opacity-100 focus-visible:opacity-100"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}

export function JournalView({ uid, entries, onEntriesChange }: JournalViewProps) {
  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null);
  const [activePageIndex, setActivePageIndex] = useState(0);
  const [activeBlockId, setActiveBlockId] = useState<string | null>(null);
  const [draftDate, setDraftDate] = useState(getLocalDateKey());
  const [draftTitle, setDraftTitle] = useState('');
  const [draftPages, setDraftPages] = useState<JournalPage[]>([]);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [editorError, setEditorError] = useState('');
  const [dirty, setDirty] = useState(false);
  const [showColorMenu, setShowColorMenu] = useState(false);
  const [showHighlightMenu, setShowHighlightMenu] = useState(false);
  const [selectedFont, setSelectedFont] = useState<JournalFontFamily>('handwriting');
  const [selectedSize, setSelectedSize] = useState<number>(17);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const imageInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const blockRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const saveTimerRef = useRef<number | null>(null);

  const sortedEntries = useMemo(
    () =>
      [...entries].sort((a, b) => {
        const cmp = b.dateKey.localeCompare(a.dateKey);
        if (cmp !== 0) return cmp;
        return b.entryId.localeCompare(a.entryId);
      }),
    [entries],
  );

  const liveMood = useMemo(
    () => analyzeJournalMood(draftTitle, draftPages),
    [draftTitle, draftPages],
  );

  const activePage = draftPages[activePageIndex] || draftPages[0] || null;
  const activeBlock = useMemo(
    () => activePage?.blocks.find((b) => b.id === activeBlockId) || activePage?.blocks[0] || null,
    [activePage, activeBlockId],
  );

  // Open an existing journal entry in the virtual diary editor
  const openEntry = (entry: JournalEntryRecord) => {
    setSelectedEntryId(entry.entryId);
    setDraftDate(entry.dateKey);
    setDraftTitle(entry.title || '');
    const safePages =
      entry.pages && entry.pages.length > 0 ? entry.pages : [createBlankPage('lined')];
    setDraftPages(JSON.parse(JSON.stringify(safePages)) as JournalPage[]);
    setActivePageIndex(0);
    setActiveBlockId(safePages[0].blocks[0]?.id || null);
    setDirty(false);
    setSaveState('saved');
    setEditorError('');
    setShowColorMenu(false);
    setShowHighlightMenu(false);
  };

  // Create a new diary entry immediately
  const handleNewEntry = () => {
    const entryId = `jr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const firstPage = createBlankPage('lined');
    const dateKey = getLocalDateKey();
    setSelectedEntryId(entryId);
    setDraftDate(dateKey);
    setDraftTitle('');
    setDraftPages([firstPage]);
    setActivePageIndex(0);
    setActiveBlockId(firstPage.blocks[0].id);
    setDirty(true);
    setSaveState('idle');
    setEditorError('');
    setShowColorMenu(false);
    setShowHighlightMenu(false);
  };

  // Persist helper (debounced auto-save to Firestore)
  const persistEntry = useCallback(
    async (
      entryId: string,
      dateKey: string,
      title: string,
      pages: JournalPage[],
      isNew: boolean,
    ) => {
      setSaveState('saving');
      setEditorError('');

      const mood = analyzeJournalMood(title, pages);
      const plain = extractPlainText(pages);
      const plainPreview = plain.slice(0, 600);
      const safePages = buildFirestoreSafePages(pages);

      // Guard against exceeding Firestore's 1MB document limit
      const approxBytes = JSON.stringify(safePages).length;
      if (approxBytes > 880000) {
        setSaveState('error');
        setEditorError(
          'This entry has too many large images for one diary document. Try removing an image or starting a new entry.',
        );
        return;
      }

      const payload = {
        uid,
        entryId,
        dateKey,
        title: title.trim().slice(0, 120),
        pages: safePages,
        moodEmoji: mood.emoji,
        moodLabel: mood.label,
        plainPreview,
        updatedAt: serverTimestamp(),
        ...(isNew ? { createdAt: serverTimestamp() } : {}),
      };

      const docRef = doc(db, 'users', uid, 'journals', entryId);
      try {
        if (isNew) {
          await setDoc(docRef, payload);
        } else {
          await setDoc(docRef, payload, { merge: true });
        }
        const localRecord: JournalEntryRecord = {
          uid,
          entryId,
          dateKey,
          title: title.trim().slice(0, 120),
          pages: safePages,
          moodEmoji: mood.emoji,
          moodLabel: mood.label,
          plainPreview,
        };
        onEntriesChange((prev) => {
          const exists = prev.some((e) => e.entryId === entryId);
          return exists
            ? prev.map((e) => (e.entryId === entryId ? { ...e, ...localRecord } : e))
            : [localRecord, ...prev];
        });
        setSaveState('saved');
        setDirty(false);
      } catch (err) {
        setSaveState('error');
        setEditorError('Could not save your journal entry right now.');
        try {
          handleFirestoreError(err, OperationType.WRITE, `users/${uid}/journals/${entryId}`);
        } catch {
          // Handled inline
        }
      }
    },
    [uid, onEntriesChange],
  );

  useEffect(() => {
    if (!selectedEntryId || !dirty || draftPages.length === 0) return;
    if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);

    saveTimerRef.current = window.setTimeout(() => {
      const isNew = !entries.some((e) => e.entryId === selectedEntryId);
      void persistEntry(selectedEntryId, draftDate, draftTitle, draftPages, isNew);
    }, 850);

    return () => {
      if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
    };
  }, [selectedEntryId, dirty, draftDate, draftTitle, draftPages, entries, persistEntry]);

  const markDirty = () => {
    setDirty(true);
    setSaveState('idle');
    setEditorError('');
  };

  const handleBackToList = async () => {
    if (selectedEntryId && dirty && draftPages.length > 0) {
      if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
      const isNew = !entries.some((e) => e.entryId === selectedEntryId);
      await persistEntry(selectedEntryId, draftDate, draftTitle, draftPages, isNew);
    }
    setSelectedEntryId(null);
    setConfirmDeleteId(null);
  };

  const handleDeleteEntry = async (entry: JournalEntryRecord) => {
    try {
      // Remove any local videos associated with this entry
      for (const page of entry.pages || []) {
        for (const m of page.media || []) {
          if (m.localMediaId) {
            void deleteLocalVideoBlob(m.localMediaId);
          }
        }
      }
      await deleteDoc(doc(db, 'users', uid, 'journals', entry.entryId));
      onEntriesChange((prev) => prev.filter((item) => item.entryId !== entry.entryId));
      if (selectedEntryId === entry.entryId) {
        setSelectedEntryId(null);
      }
      setConfirmDeleteId(null);
    } catch {
      setEditorError('Could not delete this entry right now.');
    }
  };

  // --- Page Management ---
  const handleAddPage = (style: PaperStyle = 'lined') => {
    if (draftPages.length >= 50) {
      setEditorError('Maximum 50 pages per entry. You can start a fresh entry to keep writing.');
      return;
    }
    const newPage = createBlankPage(style);
    setDraftPages((prev) => [...prev, newPage]);
    setActivePageIndex(draftPages.length);
    setActiveBlockId(newPage.blocks[0].id);
    markDirty();
  };

  const handleDeleteCurrentPage = () => {
    if (draftPages.length <= 1) return;
    const removed = draftPages[activePageIndex];
    removed?.media.forEach((m) => {
      if (m.localMediaId) void deleteLocalVideoBlob(m.localMediaId);
    });
    const nextPages = draftPages.filter((_, idx) => idx !== activePageIndex);
    const nextIdx = Math.max(0, activePageIndex - 1);
    setDraftPages(nextPages);
    setActivePageIndex(nextIdx);
    setActiveBlockId(nextPages[nextIdx]?.blocks[0]?.id || null);
    markDirty();
  };

  const handleChangePageStyle = (paperStyle: PaperStyle) => {
    setDraftPages((prev) =>
      prev.map((page, idx) => (idx === activePageIndex ? { ...page, paperStyle } : page)),
    );
    markDirty();
  };

  // --- Block & Rich Text Commands ---
  const updateBlock = (blockId: string, updater: (b: JournalBlock) => JournalBlock) => {
    setDraftPages((prev) =>
      prev.map((page, idx) =>
        idx === activePageIndex
          ? { ...page, blocks: page.blocks.map((b) => (b.id === blockId ? updater(b) : b)) }
          : page,
      ),
    );
    markDirty();
  };

  const addBlockAfter = (afterBlockId: string, type?: JournalBlock['type']) => {
    const page = draftPages[activePageIndex];
    if (!page) return;
    const idx = page.blocks.findIndex((b) => b.id === afterBlockId);
    const currentType = page.blocks[idx]?.type;
    const nextType =
      type ||
      (currentType === 'bullet' || currentType === 'number' ? currentType : 'paragraph');
    const created = createBlankBlock(nextType);
    const nextBlocks = [...page.blocks];
    nextBlocks.splice(idx + 1, 0, created);
    setDraftPages((prev) =>
      prev.map((p, i) => (i === activePageIndex ? { ...p, blocks: nextBlocks } : p)),
    );
    setActiveBlockId(created.id);
    markDirty();
    window.requestAnimationFrame(() => {
      blockRefs.current[created.id]?.focus();
    });
  };

  const deleteBlock = (blockId: string) => {
    const page = draftPages[activePageIndex];
    if (!page || page.blocks.length <= 1) return;
    const nextBlocks = page.blocks.filter((b) => b.id !== blockId);
    setDraftPages((prev) =>
      prev.map((p, i) => (i === activePageIndex ? { ...p, blocks: nextBlocks } : p)),
    );
    setActiveBlockId(nextBlocks[0]?.id || null);
    markDirty();
  };

  const applyExecCommand = (command: string, value?: string) => {
    const targetId = activeBlock?.id;
    const targetEl = targetId ? blockRefs.current[targetId] : null;
    if (targetEl && document.activeElement !== targetEl) {
      targetEl.focus();
    }
    try {
      document.execCommand(command, false, value);
    } catch {
      // Fallback safely if browser blocks execCommand
    }
    if (targetId && targetEl) {
      const spans = parseDomToSpans(targetEl);
      updateBlock(targetId, (b) => ({ ...b, spans }));
    }
  };

  const handleApplyFont = (family: JournalFontFamily) => {
    setSelectedFont(family);
    const css = getFontCss(family);
    const targetId = activeBlock?.id;
    const targetEl = targetId ? blockRefs.current[targetId] : null;
    if (!targetId || !targetEl) return;

    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && !sel.isCollapsed && targetEl.contains(sel.anchorNode)) {
      const range = sel.getRangeAt(0);
      const wrapper = document.createElement('span');
      wrapper.style.fontFamily = css;
      try {
        range.surroundContents(wrapper);
      } catch {
        const extracted = range.extractContents();
        wrapper.appendChild(extracted);
        range.insertNode(wrapper);
      }
      updateBlock(targetId, (b) => ({ ...b, spans: parseDomToSpans(targetEl) }));
    } else {
      applyExecCommand('fontName', css);
    }
  };

  const handleApplyFontSize = (px: number) => {
    setSelectedSize(px);
    const mapped = FONT_SIZE_MAP[px] || '3';
    applyExecCommand('fontSize', mapped);
  };

  const handleApplyAlign = (align: TextAlignOption) => {
    if (!activeBlock) return;
    updateBlock(activeBlock.id, (b) => ({ ...b, align }));
  };

  const handleApplyBlockType = (type: JournalBlock['type']) => {
    if (!activeBlock) return;
    updateBlock(activeBlock.id, (b) => ({
      ...b,
      type: b.type === type ? 'paragraph' : type,
    }));
  };

  // --- Media Attachments (Images in Firestore, Videos in IndexedDB) ---
  const handleAddImage = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setEditorError('');
    try {
      const dataUrl = await compressDiaryImage(file);
      const item: JournalMediaItem = {
        id: `img_${crypto.randomUUID().slice(0, 8)}`,
        kind: 'image',
        name: file.name,
        mimeType: 'image/jpeg',
        dataUrl,
      };
      setDraftPages((prev) =>
        prev.map((page, idx) =>
          idx === activePageIndex ? { ...page, media: [...page.media, item] } : page,
        ),
      );
      markDirty();
    } catch (err) {
      setEditorError(err instanceof Error ? err.message : 'Could not add image.');
    } finally {
      if (imageInputRef.current) imageInputRef.current.value = '';
    }
  };

  const handleAddVideo = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setEditorError('');
    if (!file.type.startsWith('video/')) {
      setEditorError('Please choose a valid video file.');
      return;
    }
    if (file.size > 40 * 1024 * 1024) {
      setEditorError('Please choose a video smaller than 40 MB.');
      return;
    }
    try {
      const localMediaId = `vid_${uid}_${crypto.randomUUID().slice(0, 10)}`;
      await saveLocalVideoBlob(localMediaId, file);
      const item: JournalMediaItem = {
        id: `med_${crypto.randomUUID().slice(0, 8)}`,
        kind: 'video',
        name: file.name,
        mimeType: file.type,
        localMediaId,
      };
      setDraftPages((prev) =>
        prev.map((page, idx) =>
          idx === activePageIndex ? { ...page, media: [...page.media, item] } : page,
        ),
      );
      markDirty();
    } catch {
      setEditorError('Could not store video in browser storage.');
    } finally {
      if (videoInputRef.current) videoInputRef.current.value = '';
    }
  };

  const handleRemoveMedia = (mediaItem: JournalMediaItem) => {
    if (mediaItem.localMediaId) {
      void deleteLocalVideoBlob(mediaItem.localMediaId);
    }
    setDraftPages((prev) =>
      prev.map((page, idx) =>
        idx === activePageIndex
          ? { ...page, media: page.media.filter((m) => m.id !== mediaItem.id) }
          : page,
      ),
    );
    markDirty();
  };

  // ==================== GALLERY / LIST VIEW (matching DearPages screenshot) ====================
  if (!selectedEntryId) {
    return (
      <main
        className="flex min-h-[calc(100vh-68px)] flex-1 flex-col justify-between"
        style={{
          backgroundColor: '#FAF7F2',
          backgroundImage:
            'repeating-linear-gradient(to bottom, transparent 0px, transparent 39px, #EAE2D7 40px)',
        }}
      >
        <div>
          {/* Top Diary Bar matching reference image */}
          <div className="border-b border-[#E3DBD0] bg-[#FAF7F2]/95 px-5 py-5 backdrop-blur-sm sm:px-8">
            <div className="mx-auto flex max-w-[1260px] flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <BookOpen className="h-7 w-7 text-[#1E1B18]" strokeWidth={1.7} />
                <h1
                  className="text-3xl font-medium tracking-tight text-[#1E1B18] sm:text-[34px]"
                  style={{ fontFamily: '"Patrick Hand", cursive, sans-serif' }}
                >
                  DearPages
                </h1>
              </div>

              <button
                type="button"
                onClick={handleNewEntry}
                className="inline-flex items-center gap-2 rounded-lg bg-[#1E1B18] px-5 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#3A342F]"
              >
                <Plus className="h-4 w-4" />
                <span>New Entry</span>
              </button>
            </div>
          </div>

          {/* Diary Entry Cards Grid */}
          <div className="mx-auto max-w-[1260px] px-5 py-9 sm:px-8">
            {sortedEntries.length === 0 ? (
              <div className="mx-auto max-w-md rounded-2xl border border-[#DFD6CA] bg-[#FFFDF9] p-10 text-center shadow-[0_8px_28px_rgba(30,27,24,0.06)]">
                <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#EFE9E0] text-[#5C544C]">
                  <BookOpen className="h-6 w-6" />
                </div>
                <h2
                  className="text-2xl text-[#1E1B18]"
                  style={{ fontFamily: '"Patrick Hand", cursive, sans-serif' }}
                >
                  Your virtual diary is ready
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[#665E55]">
                  Write across lined, square-boxed, plain, dotted, or Cornell pages, attach photos
                  or videos, and let MindMitra reflect the mood of each entry.
                </p>
                <button
                  type="button"
                  onClick={handleNewEntry}
                  className="mt-6 inline-flex items-center gap-2 rounded-lg bg-[#1E1B18] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#3A342F]"
                >
                  <Plus className="h-4 w-4" />
                  <span>Write your first page</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
                {sortedEntries.map((entry) => {
                  const firstImage = entry.pages
                    ?.flatMap((p) => p.media || [])
                    .find((m) => m.kind === 'image' && m.dataUrl);
                  const hasVideo = entry.pages
                    ?.flatMap((p) => p.media || [])
                    .some((m) => m.kind === 'video');
                  const pageCount = entry.pages?.length || 1;

                  return (
                    <article
                      key={entry.entryId}
                      onClick={() => openEntry(entry)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          openEntry(entry);
                        }
                      }}
                      className="group flex cursor-pointer flex-col overflow-hidden rounded-2xl border border-[#DFD6CA] bg-[#FFFDF9] p-5 shadow-[0_6px_22px_rgba(30,27,24,0.06)] transition-all hover:-translate-y-0.5 hover:border-[#C86D51]/60 hover:shadow-[0_12px_30px_rgba(30,27,24,0.1)]"
                      style={{
                        backgroundColor: '#FFFDF9',
                        backgroundImage:
                          'repeating-linear-gradient(to bottom, transparent 0px, transparent 27px, #EFE8DE 28px)',
                      }}
                    >
                      {/* Date & System-Analyzed Corner Mood Emoji */}
                      <div className="flex items-start justify-between gap-3 border-b border-[#E7DFD3] pb-2.5">
                        <div className="min-w-0">
                          <h2
                            className="truncate text-[21px] font-normal text-[#1E1B18]"
                            style={{ fontFamily: '"Patrick Hand", cursive, sans-serif' }}
                          >
                            {entry.title || formatJournalCardDate(entry.dateKey)}
                          </h2>
                          {entry.title && (
                            <p className="text-[11px] text-[#7A7168]">
                              {formatJournalCardDate(entry.dateKey)}
                            </p>
                          )}
                        </div>
                        <span
                          title={`Detected mood: ${entry.moodLabel}`}
                          aria-label={`Detected mood: ${entry.moodLabel}`}
                          className="shrink-0 text-2xl leading-none transition-transform group-hover:scale-110"
                        >
                          {entry.moodEmoji}
                        </span>
                      </div>

                      {/* Preview Text */}
                      <p
                        className="mt-3 line-clamp-3 min-h-[72px] text-[17px] leading-[24px] text-[#3F3933]"
                        style={{ fontFamily: '"Patrick Hand", cursive, sans-serif' }}
                      >
                        {entry.plainPreview || 'Blank diary page — tap to start writing...'}
                      </p>

                      {/* Media Thumbnail */}
                      {firstImage?.dataUrl && (
                        <div className="mt-3 aspect-[16/9] w-full overflow-hidden rounded-xl border border-[#E5DDD2] bg-[#F2ECE3]">
                          <img
                            src={firstImage.dataUrl}
                            alt="Diary entry photo"
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                          />
                        </div>
                      )}

                      {!firstImage && hasVideo && (
                        <div className="mt-3 flex aspect-[16/7] w-full items-center justify-center gap-2 rounded-xl border border-[#E5DDD2] bg-[#F2ECE3] text-xs font-medium text-[#574F46]">
                          <Video className="h-4 w-4 text-[#C86D51]" />
                          <span>Video memory attached</span>
                        </div>
                      )}

                      {/* Subtle metadata footer */}
                      <div className="mt-3 flex items-center justify-between text-[11px] font-medium text-[#7D7369]">
                        <span>
                          {pageCount} {pageCount === 1 ? 'page' : 'pages'} · {entry.moodLabel}
                        </span>
                        <span className="opacity-0 transition-opacity group-hover:opacity-100 text-[#C86D51]">
                          Open →
                        </span>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <footer className="border-t border-[#E5DDD2] bg-[#FAF7F2]/80 px-5 py-5 text-center">
          <p
            className="text-sm text-[#6A6157]"
            style={{ fontFamily: '"Patrick Hand", cursive, sans-serif' }}
          >
            © 2026 MindMitra DearPages. Your personal journal.
          </p>
        </footer>
      </main>
    );
  }

  // ==================== MULTI-PAGE VIRTUAL DIARY EDITOR ====================
  const activeEntryObj = entries.find((e) => e.entryId === selectedEntryId) || null;
  let numberedCounter = 0;

  return (
    <main
      className="flex min-h-[calc(100vh-68px)] flex-1 flex-col px-4 py-6 sm:px-6 lg:px-8"
      style={{
        backgroundColor: '#F5EFE7',
        backgroundImage:
          'repeating-linear-gradient(to bottom, transparent 0px, transparent 39px, #E9E0D3 40px)',
      }}
    >
      <div className="mx-auto w-full max-w-4xl">
        {/* Top Editor Header */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => void handleBackToList()}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#D8CFC3] bg-[#FFFDF9] px-4 py-1.5 text-sm font-medium text-[#2A241E] transition-colors hover:border-[#C86D51] hover:text-[#C86D51]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>All Pages</span>
          </button>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Live System-Analyzed Mood Pill */}
            <div
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E2D9CE] bg-[#FFFDF9] px-3 py-1 text-xs font-medium text-[#4F4840]"
              title="Automatically detected from what you write"
            >
              <span className="text-base leading-none">{liveMood.emoji}</span>
              <span>{liveMood.label}</span>
            </div>

            {/* Auto-save indicator */}
            <div className="min-w-[82px] text-right text-xs font-medium">
              {saveState === 'saving' && (
                <span className="inline-flex items-center gap-1 text-[#736A60]">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Saving…
                </span>
              )}
              {saveState === 'saved' && (
                <span className="inline-flex items-center gap-1 text-[#426644]">
                  <Check className="h-3 w-3" />
                  Saved
                </span>
              )}
            </div>

            {activeEntryObj && (
              <button
                type="button"
                onClick={() => setConfirmDeleteId(activeEntryObj.entryId)}
                aria-label="Delete entry"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#DFD6CA] bg-[#FFFDF9] text-[#7A7168] hover:border-[#C86D51] hover:text-[#A54026]"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {/* Confirm delete inline bar */}
        {confirmDeleteId && activeEntryObj && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#C86D51]/40 bg-[#FDF3EE] px-4 py-2.5 text-sm text-[#6E3422]">
            <span>Delete this journal entry and all its pages?</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="rounded-full border border-[#D8CFC3] bg-white px-3 py-1 text-xs font-medium text-[#2A241E]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleDeleteEntry(activeEntryObj)}
                className="rounded-full bg-[#B44A2D] px-3 py-1 text-xs font-medium text-white hover:bg-[#963920]"
              >
                Delete
              </button>
            </div>
          </div>
        )}

        {/* Formatting Toolbar */}
        <div className="mb-4 rounded-2xl border border-[#DFD6CA] bg-[#FFFDF9]/95 p-2.5 shadow-sm backdrop-blur-sm">
          <div className="flex flex-wrap items-center gap-1.5">
            {/* Font Family */}
            <select
              aria-label="Font family"
              value={selectedFont}
              onChange={(event) => handleApplyFont(event.target.value as JournalFontFamily)}
              className="rounded-lg border border-[#E2D9CE] bg-white px-2 py-1 text-xs font-medium text-[#2A241E] focus:border-[#C86D51] focus:outline-none"
            >
              {FONT_FAMILY_OPTIONS.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </select>

            {/* Font Size */}
            <select
              aria-label="Font size"
              value={selectedSize}
              onChange={(event) => handleApplyFontSize(Number(event.target.value))}
              className="rounded-lg border border-[#E2D9CE] bg-white px-2 py-1 text-xs font-medium tabular-nums text-[#2A241E] focus:border-[#C86D51] focus:outline-none"
            >
              {FONT_SIZE_OPTIONS.map((sz) => (
                <option key={sz} value={sz}>
                  {sz}px
                </option>
              ))}
            </select>

            <span className="mx-0.5 h-5 w-px bg-[#E5DDD2]" />

            {/* Inline Styles */}
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                applyExecCommand('bold');
              }}
              title="Bold"
              className="rounded-lg p-1.5 text-[#3F3933] hover:bg-[#EFE8DE]"
            >
              <Bold className="h-4 w-4" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                applyExecCommand('italic');
              }}
              title="Italic"
              className="rounded-lg p-1.5 text-[#3F3933] hover:bg-[#EFE8DE]"
            >
              <Italic className="h-4 w-4" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                applyExecCommand('underline');
              }}
              title="Underline"
              className="rounded-lg p-1.5 text-[#3F3933] hover:bg-[#EFE8DE]"
            >
              <Underline className="h-4 w-4" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                applyExecCommand('strikeThrough');
              }}
              title="Strikethrough"
              className="rounded-lg p-1.5 text-[#3F3933] hover:bg-[#EFE8DE]"
            >
              <Strikethrough className="h-4 w-4" />
            </button>

            {/* Text Color Dropdown */}
            <div className="relative">
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  setShowHighlightMenu(false);
                  setShowColorMenu((prev) => !prev);
                }}
                title="Text color"
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-[#3F3933] hover:bg-[#EFE8DE]"
              >
                <Type className="h-4 w-4" />
                <span className="h-1.5 w-3 rounded-full bg-[#B4553A]" />
              </button>
              {showColorMenu && (
                <div className="absolute left-0 top-9 z-30 flex items-center gap-1.5 rounded-xl border border-[#DFD6CA] bg-white p-2 shadow-lg">
                  {TEXT_COLOR_OPTIONS.map((swatch) => (
                    <button
                      key={swatch.value}
                      type="button"
                      title={swatch.label}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        applyExecCommand('foreColor', swatch.value);
                        setShowColorMenu(false);
                      }}
                      className="h-6 w-6 rounded-full border border-[#D8CFC3] transition-transform hover:scale-110"
                      style={{ backgroundColor: swatch.value }}
                    />
                  ))}
                  <input
                    type="color"
                    aria-label="Custom text color"
                    onChange={(e) => {
                      applyExecCommand('foreColor', e.target.value);
                      setShowColorMenu(false);
                    }}
                    className="h-6 w-6 cursor-pointer rounded border-0 bg-transparent p-0"
                  />
                </div>
              )}
            </div>

            {/* Highlight Color Dropdown */}
            <div className="relative">
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  setShowColorMenu(false);
                  setShowHighlightMenu((prev) => !prev);
                }}
                title="Highlight color"
                className="rounded-lg p-1.5 text-[#3F3933] hover:bg-[#EFE8DE]"
              >
                <Highlighter className="h-4 w-4" />
              </button>
              {showHighlightMenu && (
                <div className="absolute left-0 top-9 z-30 flex items-center gap-1.5 rounded-xl border border-[#DFD6CA] bg-white p-2 shadow-lg">
                  {HIGHLIGHT_COLOR_OPTIONS.map((swatch) => (
                    <button
                      key={swatch.label}
                      type="button"
                      title={swatch.label}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        applyExecCommand('hiliteColor', swatch.value || 'transparent');
                        setShowHighlightMenu(false);
                      }}
                      className="flex h-6 w-6 items-center justify-center rounded-full border border-[#D8CFC3] text-[10px] transition-transform hover:scale-110"
                      style={{ backgroundColor: swatch.value || '#FFFFFF' }}
                    >
                      {!swatch.value ? '×' : ''}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <span className="mx-0.5 h-5 w-px bg-[#E5DDD2]" />

            {/* Alignment */}
            <button
              type="button"
              onClick={() => handleApplyAlign('left')}
              title="Align left"
              className={`rounded-lg p-1.5 ${
                activeBlock?.align === 'left'
                  ? 'bg-[#DDE6DA] text-[#1E2E1F]'
                  : 'text-[#3F3933] hover:bg-[#EFE8DE]'
              }`}
            >
              <AlignLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => handleApplyAlign('center')}
              title="Align center"
              className={`rounded-lg p-1.5 ${
                activeBlock?.align === 'center'
                  ? 'bg-[#DDE6DA] text-[#1E2E1F]'
                  : 'text-[#3F3933] hover:bg-[#EFE8DE]'
              }`}
            >
              <AlignCenter className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => handleApplyAlign('right')}
              title="Align right"
              className={`rounded-lg p-1.5 ${
                activeBlock?.align === 'right'
                  ? 'bg-[#DDE6DA] text-[#1E2E1F]'
                  : 'text-[#3F3933] hover:bg-[#EFE8DE]'
              }`}
            >
              <AlignRight className="h-4 w-4" />
            </button>

            <span className="mx-0.5 h-5 w-px bg-[#E5DDD2]" />

            {/* Block Types */}
            <button
              type="button"
              onClick={() => handleApplyBlockType('heading')}
              title="Heading"
              className={`rounded-lg px-2 py-1 text-xs font-bold ${
                activeBlock?.type === 'heading'
                  ? 'bg-[#DDE6DA] text-[#1E2E1F]'
                  : 'text-[#3F3933] hover:bg-[#EFE8DE]'
              }`}
            >
              H
            </button>
            <button
              type="button"
              onClick={() => handleApplyBlockType('bullet')}
              title="Bullet list"
              className={`rounded-lg p-1.5 ${
                activeBlock?.type === 'bullet'
                  ? 'bg-[#DDE6DA] text-[#1E2E1F]'
                  : 'text-[#3F3933] hover:bg-[#EFE8DE]'
              }`}
            >
              <List className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => handleApplyBlockType('number')}
              title="Numbered list"
              className={`rounded-lg p-1.5 ${
                activeBlock?.type === 'number'
                  ? 'bg-[#DDE6DA] text-[#1E2E1F]'
                  : 'text-[#3F3933] hover:bg-[#EFE8DE]'
              }`}
            >
              <ListOrdered className="h-4 w-4" />
            </button>

            <span className="mx-0.5 h-5 w-px bg-[#E5DDD2]" />

            {/* Attach Image / Video */}
            <input
              ref={imageInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={handleAddImage}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => imageInputRef.current?.click()}
              className="inline-flex items-center gap-1 rounded-lg border border-[#E2D9CE] bg-white px-2.5 py-1 text-xs font-medium text-[#2A241E] hover:border-[#C86D51] hover:text-[#C86D51]"
            >
              <ImageIcon className="h-3.5 w-3.5" />
              <span>Photo</span>
            </button>

            <input
              ref={videoInputRef}
              type="file"
              accept="video/*"
              onChange={handleAddVideo}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => videoInputRef.current?.click()}
              className="inline-flex items-center gap-1 rounded-lg border border-[#E2D9CE] bg-white px-2.5 py-1 text-xs font-medium text-[#2A241E] hover:border-[#C86D51] hover:text-[#C86D51]"
            >
              <Video className="h-3.5 w-3.5" />
              <span>Video</span>
            </button>
          </div>

          {/* Per-Page Paper Style Picker */}
          {activePage && (
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#EFE8DE] pt-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-[11px] font-medium text-[#7A7168]">
                  Page {activePageIndex + 1} paper:
                </span>
                {PAPER_STYLE_OPTIONS.map((styleOpt) => (
                  <button
                    key={styleOpt.id}
                    type="button"
                    title={styleOpt.description}
                    onClick={() => handleChangePageStyle(styleOpt.id)}
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                      activePage.paperStyle === styleOpt.id
                        ? 'border-[#C86D51] bg-[#C86D51]/12 text-[#8E3F27]'
                        : 'border-[#E2D9CE] bg-white text-[#574F46] hover:border-[#C86D51]/50'
                    }`}
                  >
                    {styleOpt.label}
                  </button>
                ))}
              </div>

              {draftPages.length > 1 && (
                <button
                  type="button"
                  onClick={handleDeleteCurrentPage}
                  className="text-[11px] font-medium text-[#A54026] hover:underline"
                >
                  Remove this page
                </button>
              )}
            </div>
          )}
        </div>

        {editorError && (
          <p className="mb-3 rounded-xl bg-[#C86D51]/10 px-4 py-2 text-xs text-[#9F3D22]" role="alert">
            {editorError}
          </p>
        )}

        {/* Active Virtual Diary Sheet */}
        {activePage && (
          <div
            className="relative min-h-[540px] rounded-2xl border border-[#DFD6CA] p-6 shadow-[0_14px_40px_rgba(30,27,24,0.08)] sm:p-9"
            style={getPaperBackgroundStyle(activePage.paperStyle)}
          >
            {/* Corner system-detected mood emoji */}
            <span
              title={`Detected mood: ${liveMood.label}`}
              aria-label={`Detected mood: ${liveMood.label}`}
              className="absolute right-6 top-6 select-none text-3xl leading-none"
            >
              {liveMood.emoji}
            </span>

            {/* Date & Optional Title Header */}
            <div className="mb-5 border-b border-[#E3DBD0] pb-3 pr-12">
              <div className="flex flex-wrap items-baseline gap-3">
                <input
                  type="date"
                  value={draftDate}
                  onChange={(event) => {
                    setDraftDate(event.target.value);
                    markDirty();
                  }}
                  aria-label="Journal entry date"
                  className="rounded-lg border border-transparent bg-transparent py-0.5 text-sm font-medium text-[#665E55] hover:border-[#DFD6CA] focus:border-[#C86D51] focus:bg-white focus:outline-none"
                />
                <span className="text-xs text-[#90867B]">
                  {formatJournalCardDate(draftDate)}
                </span>
              </div>
              <input
                type="text"
                value={draftTitle}
                onChange={(event) => {
                  setDraftTitle(event.target.value);
                  markDirty();
                }}
                maxLength={120}
                placeholder="Give today's diary entry a title (optional)..."
                style={{ fontFamily: '"Patrick Hand", cursive, sans-serif' }}
                className="mt-1.5 w-full bg-transparent text-2xl text-[#1E1B18] placeholder-[#A89E92] focus:outline-none sm:text-[28px]"
              />
            </div>

            {/* Cornell layout cue column */}
            {activePage.paperStyle === 'cornell' ? (
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-[120px_1fr]">
                <div>
                  <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-[#B46E5A]">
                    Cues / Key Words
                  </p>
                  <textarea
                    rows={8}
                    value={activePage.cueNote || ''}
                    onChange={(event) => {
                      const val = event.target.value;
                      setDraftPages((prev) =>
                        prev.map((p, i) => (i === activePageIndex ? { ...p, cueNote: val } : p)),
                      );
                      markDirty();
                    }}
                    placeholder="Key words..."
                    style={{ fontFamily: '"Patrick Hand", cursive, sans-serif' }}
                    className="w-full resize-none bg-transparent text-[15px] leading-7 text-[#5C4338] placeholder-[#B0A198] focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  {activePage.blocks.map((block) => {
                    if (block.type === 'number') numberedCounter += 1;
                    else numberedCounter = 0;
                    return (
                      <RichBlockEditor
                        key={block.id}
                        block={block}
                        indexInList={numberedCounter}
                        active={activeBlock?.id === block.id}
                        onFocus={() => setActiveBlockId(block.id)}
                        onChangeSpans={(spans) => updateBlock(block.id, (b) => ({ ...b, spans }))}
                        onRegisterRef={(el) => {
                          blockRefs.current[block.id] = el;
                        }}
                        onAddBelow={() => addBlockAfter(block.id)}
                        onDeleteBlock={() => deleteBlock(block.id)}
                        canDelete={activePage.blocks.length > 1}
                      />
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="space-y-1">
                {activePage.blocks.map((block) => {
                  if (block.type === 'number') numberedCounter += 1;
                  else numberedCounter = 0;
                  return (
                    <RichBlockEditor
                      key={block.id}
                      block={block}
                      indexInList={numberedCounter}
                      active={activeBlock?.id === block.id}
                      onFocus={() => setActiveBlockId(block.id)}
                      onChangeSpans={(spans) => updateBlock(block.id, (b) => ({ ...b, spans }))}
                      onRegisterRef={(el) => {
                        blockRefs.current[block.id] = el;
                      }}
                      onAddBelow={() => addBlockAfter(block.id)}
                      onDeleteBlock={() => deleteBlock(block.id)}
                      canDelete={activePage.blocks.length > 1}
                    />
                  );
                })}
              </div>
            )}

            {/* Add paragraph button */}
            <button
              type="button"
              onClick={() => {
                const last = activePage.blocks[activePage.blocks.length - 1];
                if (last) addBlockAfter(last.id, 'paragraph');
              }}
              className="mt-3 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-[#8C8175] transition-colors hover:bg-[#EFE8DE] hover:text-[#1E1B18]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add line</span>
            </button>

            {/* Attached Photos & Videos on This Page */}
            {activePage.media.length > 0 && (
              <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
                {activePage.media.map((m) => (
                  <div
                    key={m.id}
                    className="group relative overflow-hidden rounded-xl border border-[#DFD6CA] bg-white p-2 shadow-sm"
                  >
                    <button
                      type="button"
                      onClick={() => handleRemoveMedia(m)}
                      aria-label={`Remove ${m.name}`}
                      className="absolute right-3.5 top-3.5 z-10 flex h-7 w-7 items-center justify-center rounded-full bg-[#1E1B18]/70 text-white opacity-0 transition-opacity hover:bg-[#B44A2D] group-hover:opacity-100"
                    >
                      <X className="h-4 w-4" />
                    </button>

                    {m.kind === 'image' && m.dataUrl && (
                      <img
                        src={m.dataUrl}
                        alt={m.name}
                        className="max-h-72 w-full rounded-lg object-cover"
                      />
                    )}
                    {m.kind === 'video' && m.localMediaId && (
                      <LocalVideoPreview localMediaId={m.localMediaId} name={m.name} />
                    )}
                    <p className="mt-1.5 truncate px-1 text-[11px] text-[#7A7168]">
                      {m.kind === 'video' ? `${m.name} (stored on this device)` : m.name}
                    </p>
                  </div>
                ))}
              </div>
            )}

            {/* Cornell Bottom Summary */}
            {activePage.paperStyle === 'cornell' && (
              <div className="mt-8 border-t-2 border-[#E3B8AC] pt-3">
                <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-[#B46E5A]">
                  Summary
                </p>
                <textarea
                  rows={2}
                  value={activePage.summaryNote || ''}
                  onChange={(event) => {
                    const val = event.target.value;
                    setDraftPages((prev) =>
                      prev.map((p, i) => (i === activePageIndex ? { ...p, summaryNote: val } : p)),
                    );
                    markDirty();
                  }}
                  placeholder="Summarize the takeaway of this page..."
                  style={{ fontFamily: '"Patrick Hand", cursive, sans-serif' }}
                  className="w-full resize-none bg-transparent text-[16px] text-[#3F3933] placeholder-[#B0A198] focus:outline-none"
                />
              </div>
            )}
          </div>
        )}

        {/* Multi-Page Navigation Strip */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#DFD6CA] bg-[#FFFDF9]/95 px-4 py-3 shadow-sm">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={activePageIndex === 0}
              onClick={() => {
                const next = Math.max(0, activePageIndex - 1);
                setActivePageIndex(next);
                setActiveBlockId(draftPages[next]?.blocks[0]?.id || null);
              }}
              aria-label="Previous page"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E2D9CE] text-[#3F3933] hover:bg-[#EFE8DE] disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            {draftPages.map((pg, idx) => (
              <button
                key={pg.id}
                type="button"
                onClick={() => {
                  setActivePageIndex(idx);
                  setActiveBlockId(pg.blocks[0]?.id || null);
                }}
                className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                  idx === activePageIndex
                    ? 'bg-[#1E1B18] text-white'
                    : 'bg-[#F2ECE3] text-[#574F46] hover:bg-[#E6DED2]'
                }`}
              >
                {idx + 1} · {PAPER_STYLE_OPTIONS.find((s) => s.id === pg.paperStyle)?.label}
              </button>
            ))}

            <button
              type="button"
              disabled={activePageIndex >= draftPages.length - 1}
              onClick={() => {
                const next = Math.min(draftPages.length - 1, activePageIndex + 1);
                setActivePageIndex(next);
                setActiveBlockId(draftPages[next]?.blocks[0]?.id || null);
              }}
              aria-label="Next page"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E2D9CE] text-[#3F3933] hover:bg-[#EFE8DE] disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleAddPage(activePage?.paperStyle || 'lined')}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#C86D51] px-4 py-1.5 text-xs font-medium text-white shadow-sm transition-colors hover:bg-[#B35A3F]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Page</span>
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
