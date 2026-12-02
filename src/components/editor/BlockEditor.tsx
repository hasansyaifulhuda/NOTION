"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Bold,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Code,
  Columns3,
  Copy,
  Highlighter,
  Info,
  Italic,
  Lightbulb,
  Link2,
  Minimize2,
  Plus,
  Sparkles,
  Strikethrough,
  Trash2,
  Underline as UnderlineIcon,
  Wand2,
  X,
} from "lucide-react";
import {
  blocksToPlainText,
  createNewBlock,
  normalizeBlockImages,
  NOTION_TEXT_COLORS,
  parseBlocksFromPage,
  serializeBlocksToDoc,
} from "@/lib/blocks";
import { buildAllBlocksShowcase } from "@/lib/blockShowcase";
import { normalizeAndSanitizeUrl, sanitizeImageUrl, sanitizeSafeUrl } from "@/lib/sanitize";
import { isGDriveConfigured, uploadMediaViaOAuth } from "@/lib/storage/gdrive";
import type {
  AccessRole,
  EditorBlock,
  ImageBlockItem,
  LocalHighlight,
  TiptapDocument,
  WorkspacePage,
} from "@/types/workspace";
import {
  BLOCK_MENU_GROUPS,
  type BlockCatalogActionId,
} from "@/components/editor/BlockCatalog";
import { DriveFolderPickerModal } from "@/components/editor/DriveFolderPickerModal";
import { HeadingMinibar, type TocHeading } from "@/components/editor/HeadingMinibar";
import { ImageBlockView } from "@/components/editor/ImageBlockView";
import {
  InlineText,
  normalizePastedInlineMath,
  toggleSuperscriptSelection,
} from "@/components/editor/InlineText";
import {
  AsciiSymbolBlockView,
  MermaidBlockView,
  VideoBlockView,
} from "@/components/editor/MediaBlocks";
import {
  DiagnosticChecklistBlockView,
  DiffComparisonBlockView,
  IpTableBlockView,
} from "@/components/editor/NetworkAdvancedBlocks";
import {
  LabStepBlockView,
  MultiPlatformConfigBlockView,
} from "@/components/editor/NetworkBlocks";
import { MikrotikBlockView } from "@/components/editor/MikrotikBlockView";
import {
  BookmarkBlockView,
  CodeBlockView,
  computeSmartTablePatch,
  DriveAttachmentBlockView,
  type SmartTablePreset,
  TableBlockView,
} from "@/components/editor/SpecialBlocks";
import { PageIcon } from "@/components/PageIcon";

interface BlockEditorProps {
  page: WorkspacePage;
  allPages: WorkspacePage[];
  role: AccessRole;
  fontClass: string;
  textSizeClass: string;
  localHighlights: LocalHighlight[];
  onSaveContent: (
    pageId: string,
    json: TiptapDocument,
    plainText: string
  ) => void;
  onSaveHighlight: (text: string) => Promise<void>;
  onDeleteHighlight: (id: string) => Promise<void>;
  onSelectPageById: (pageId: string) => void;
  onRequestCreateSubpage: () => void;
  onOpenAiPaste?: (afterBlockId?: string | null) => void;
  onNotify?: (message: string) => void;
}

const CALLOUT_THEMES: Array<{
  key: "info" | "tips" | "warning" | "important";
  label: string;
  color: string;
  boxClass: string;
  Icon: typeof Info;
}> = [
  {
    key: "info",
    label: "Info",
    color: "#2F80ED",
    boxClass: "border-[#2F80ED]/35 bg-[#2F80ED]/[0.07]",
    Icon: Info,
  },
  {
    key: "tips",
    label: "Tips",
    color: "#27AE60",
    boxClass: "border-[#27AE60]/35 bg-[#27AE60]/[0.07]",
    Icon: Lightbulb,
  },
  {
    key: "warning",
    label: "Peringatan",
    color: "#F2994A",
    boxClass: "border-[#F2994A]/40 bg-[#F2994A]/[0.08]",
    Icon: AlertTriangle,
  },
  {
    key: "important",
    label: "Penting",
    color: "#EB5757",
    boxClass: "border-[#EB5757]/40 bg-[#EB5757]/[0.08]",
    Icon: CheckCircle2,
  },
];

const TEXT_BLOCK_STYLE: Record<string, string> = {
  heading1: "font-editorial pt-3 text-[1.75rem] font-medium leading-[1.25] tracking-tight",
  heading2: "font-editorial pt-2 text-[1.375rem] font-medium leading-[1.3] tracking-tight",
  heading3: "pt-1 text-[1.125rem] font-semibold leading-[1.35]",
  paragraph: "leading-[1.75]",
  quote: "leading-[1.7] text-[var(--text-secondary)]",
  callout: "leading-[1.7]",
  bulletList: "leading-[1.7]",
  orderedList: "leading-[1.7]",
};

const TEXT_BLOCK_PLACEHOLDER: Record<string, string> = {
  heading1: "Heading 1",
  heading2: "Heading 2",
  heading3: "Heading 3",
  paragraph: "Tulis paragraf...",
  quote: "Tulis kutipan...",
  callout: "Tulis catatan penting...",
  bulletList: "Tulis poin (Enter untuk poin baru)...",
  orderedList: "Tulis langkah (Enter untuk baris baru)...",
};

function buildBlockFromCatalog(actionId: BlockCatalogActionId): EditorBlock {
  if (actionId === "mermaid") {
    return {
      id: crypto.randomUUID(),
      type: "codeBlock",
      language: "mermaid",
      code: "graph TD\n  A[Mulai] --> B[Proses]\n  B --> C[Selesai]",
    };
  }
  if (actionId === "codeCisco") {
    return { id: crypto.randomUUID(), type: "codeBlock", language: "cisco", code: "" };
  }
  if (actionId === "codeLinux") {
    return {
      id: crypto.randomUUID(),
      type: "codeBlock",
      language: "linux",
      code: [
        "# Cek informasi antarmuka jaringan sebagai user biasa",
        "user$ ip addr show",
        "user$ ping -c 4 8.8.8.8",
        "",
        "# Konfigurasi sistem & paket sebagai root",
        "root# apt update && apt upgrade -y",
        "root# systemctl status networking",
      ].join("\n"),
    };
  }
  if (actionId === "codeMikrotik") {
    return { id: crypto.randomUUID(), type: "codeBlock", language: "mikrotik", code: "" };
  }
  if (actionId === "terminalOutput") {
    return { id: crypto.randomUUID(), type: "codeBlock", language: "output", code: "" };
  }
  return createNewBlock(actionId);
}

function AutoGrowTextarea({
  value,
  autoFocus,
  placeholder,
  className,
  ariaLabel,
  onChange,
  onKeyDown,
  onSelect,
  onBlur,
}: {
  value: string;
  autoFocus?: boolean;
  placeholder: string;
  className: string;
  ariaLabel: string;
  onChange: (value: string) => void;
  onKeyDown: (event: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  onSelect: (el: HTMLTextAreaElement) => void;
  onBlur: (event: React.FocusEvent<HTMLTextAreaElement>) => void;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const fieldId = useId();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);

  useEffect(() => {
    if (autoFocus && ref.current) {
      ref.current.focus();
      const len = ref.current.value.length;
      ref.current.setSelectionRange(len, len);
    }
  }, [autoFocus]);

  return (
    <textarea
      ref={ref}
      id={fieldId}
      name={fieldId}
      autoComplete="off"
      rows={1}
      value={value}
      placeholder={placeholder}
      aria-label={ariaLabel}
      onChange={(e) => onChange(e.target.value)}
      onPaste={(e) => {
        if (e.clipboardData?.files && e.clipboardData.files.length > 0) return;
        const pasted = e.clipboardData?.getData("text/plain");
        if (!pasted) return;
        const normalized = normalizePastedInlineMath(pasted);
        if (normalized === pasted) return;
        e.preventDefault();
        const el = e.currentTarget;
        const start = el.selectionStart;
        const end = el.selectionEnd;
        const nextVal = `${value.slice(0, start)}${normalized}${value.slice(end)}`;
        onChange(nextVal);
        const caret = start + normalized.length;
        requestAnimationFrame(() => {
          el.focus();
          el.setSelectionRange(caret, caret);
        });
      }}
      onKeyDown={onKeyDown}
      onSelect={(e) => onSelect(e.currentTarget)}
      onMouseUp={(e) => onSelect(e.currentTarget)}
      onKeyUp={(e) => onSelect(e.currentTarget)}
      onBlur={onBlur}
      className={`block w-full resize-none overflow-hidden border-none bg-transparent outline-none placeholder:text-[var(--text-secondary)]/55 ${className}`}
    />
  );
}

export function BlockEditor({
  page,
  allPages,
  role,
  fontClass,
  textSizeClass,
  localHighlights,
  onSaveContent,
  onSaveHighlight,
  onDeleteHighlight,
  onSelectPageById,
  onOpenAiPaste,
  onNotify,
}: BlockEditorProps) {
  const isAdmin = role === "admin";
  const containerRef = useRef<HTMLDivElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const insertMenuRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const replaceBlockIdRef = useRef<string | null>(null);
  const videoUploadBlockIdRef = useRef<string | null>(null);
  const appendImagesTargetRef = useRef<{ blockId: string; maxAdd: number } | null>(null);
  const replaceImageItemRef = useRef<{ blockId: string; itemId: string } | null>(null);
  const insertAfterBlockIdRef = useRef<string | null>(null);
  const guestFeedbackTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (guestFeedbackTimerRef.current !== null) {
        window.clearTimeout(guestFeedbackTimerRef.current);
      }
    };
  }, []);

  const [blocks, setBlocks] = useState<EditorBlock[]>(() => parseBlocksFromPage(page));
  const hydrationRef = useRef<{ id: string; contentLoaded: boolean | undefined }>({
    id: page.id,
    contentLoaded: page.content_loaded,
  });

  useEffect(() => {
    const prev = hydrationRef.current;
    const idChanged = prev.id !== page.id;
    const justHydrated =
      prev.contentLoaded === false && page.content_loaded !== false;
    hydrationRef.current = { id: page.id, contentLoaded: page.content_loaded };
    if (idChanged || justHydrated) {
      setBlocks(parseBlocksFromPage(page));
      setEditingBlockId(null);
    }
  }, [page]);
  const [editingBlockId, setEditingBlockId] = useState<string | null>(null);
  const [insertMenuBlockId, setInsertMenuBlockId] = useState<string | null>(null);
  const [autoLayoutBlockId, setAutoLayoutBlockId] = useState<string | null>(null);
  const [dragOverBlockId, setDragOverBlockId] = useState<string | null>(null);
  const [mentionMenu, setMentionMenu] = useState<{
    open: boolean;
    blockId: string;
    query: string;
    triggerStart: number;
    cursorEnd: number;
    selectedIndex: number;
  }>({
    open: false,
    blockId: "",
    query: "",
    triggerStart: 0,
    cursorEnd: 0,
    selectedIndex: 0,
  });
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [pendingUploadFiles, setPendingUploadFiles] = useState<File[]>([]);
  const [uploadingDrive, setUploadingDrive] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<string | null>(null);
  const [modalUploadError, setModalUploadError] = useState<string | null>(null);

  const [selectionToolbar, setSelectionToolbar] = useState<{
    open: boolean;
    blockId: string;
    start: number;
    end: number;
    top: number;
    left: number;
    colorMenuOpen: boolean;
    linkInputOpen: boolean;
    linkUrl: string;
  }>({
    open: false,
    blockId: "",
    start: 0,
    end: 0,
    top: 0,
    left: 0,
    colorMenuOpen: false,
    linkInputOpen: false,
    linkUrl: "",
  });

  const [guestSelection, setGuestSelection] = useState<{
    open: boolean;
    text: string;
    top: number;
    left: number;
    savedFeedback: boolean;
  }>({
    open: false,
    text: "",
    top: 0,
    left: 0,
    savedFeedback: false,
  });

  const blocksRef = useRef(blocks);
  blocksRef.current = blocks;
  const pendingCommitTimerRef = useRef<number | null>(null);
  const pendingCommitBlocksRef = useRef<EditorBlock[] | null>(null);
  const onSaveContentRef = useRef(onSaveContent);
  onSaveContentRef.current = onSaveContent;
  const pageMetaRef = useRef(page.blocks);
  pageMetaRef.current = page.blocks;
  const pageIdRef = useRef(page.id);
  pageIdRef.current = page.id;

  const flushCommitToParent = useCallback((next: EditorBlock[]) => {
    if (pendingCommitTimerRef.current !== null) {
      window.clearTimeout(pendingCommitTimerRef.current);
      pendingCommitTimerRef.current = null;
    }
    pendingCommitBlocksRef.current = null;
    const existingMeta = !Array.isArray(pageMetaRef.current)
      ? pageMetaRef.current?.meta
      : undefined;
    onSaveContentRef.current(
      pageIdRef.current,
      serializeBlocksToDoc(next, existingMeta),
      blocksToPlainText(next)
    );
  }, []);

  // Flush any debounced keystroke edits cleanly on unmount or page switch.
  useEffect(() => {
    return () => {
      if (pendingCommitTimerRef.current !== null) {
        window.clearTimeout(pendingCommitTimerRef.current);
        pendingCommitTimerRef.current = null;
      }
      const pending = pendingCommitBlocksRef.current;
      if (pending) {
        pendingCommitBlocksRef.current = null;
        const existingMeta = !Array.isArray(pageMetaRef.current)
          ? pageMetaRef.current?.meta
          : undefined;
        onSaveContentRef.current(
          pageIdRef.current,
          serializeBlocksToDoc(pending, existingMeta),
          blocksToPlainText(pending)
        );
      }
    };
  }, []);

  const commitBlocks = useCallback(
    (next: EditorBlock[], immediate = true) => {
      setBlocks(next);
      if (immediate) {
        flushCommitToParent(next);
        return;
      }
      // Debounce high-frequency text typing so WorkspaceShell header/meta stay 60fps.
      pendingCommitBlocksRef.current = next;
      if (pendingCommitTimerRef.current !== null) {
        window.clearTimeout(pendingCommitTimerRef.current);
      }
      pendingCommitTimerRef.current = window.setTimeout(() => {
        pendingCommitTimerRef.current = null;
        const latest = pendingCommitBlocksRef.current;
        pendingCommitBlocksRef.current = null;
        if (latest) {
          flushCommitToParent(latest);
        }
      }, 220);
    },
    [flushCommitToParent]
  );

  const headings: TocHeading[] = useMemo(() => {
    const out: TocHeading[] = [];
    let idx = 0;
    for (const block of blocks) {
      if (
        block.type === "heading1" ||
        block.type === "heading2" ||
        block.type === "heading3"
      ) {
        const level: 1 | 2 | 3 =
          block.type === "heading2" ? 2 : block.type === "heading3" ? 3 : 1;
        out.push({ index: idx, level, text: (block.text ?? "").trim() });
        idx += 1;
      }
    }
    return out;
  }, [blocks]);

  const labStepNumberById = useMemo(() => {
    const map = new Map<string, number>();
    let step = 0;
    for (const block of blocks) {
      if (block.type === "labStep") {
        step += 1;
        map.set(block.id, step);
      }
    }
    return map;
  }, [blocks]);

  const mentionCandidates = useMemo(() => {
    if (!mentionMenu.open) return [];
    const q = mentionMenu.query.trim().toLowerCase();
    return allPages
      .filter((p) => !p.deleted_at && p.id !== page.id)
      .filter((p) => !q || p.title.toLowerCase().includes(q))
      .slice(0, 8);
  }, [allPages, mentionMenu.open, mentionMenu.query, page.id]);

  const queueFilesForDrive = useCallback((files: File[]) => {
    if (!isAdmin || files.length === 0) return;
    if (!isGDriveConfigured()) {
      setUploadError(
        "Google Drive belum dikonfigurasi pada environment (.env.local)."
      );
      replaceBlockIdRef.current = null;
      return;
    }
    setUploadError(null);
    setModalUploadError(null);
    setPendingUploadFiles(files);
  }, [isAdmin]);

  const openFilePicker = useCallback(
    (mode: "image" | "video" | "all", replaceBlockId: string | null = null) => {
      const input = fileInputRef.current;
      if (!input || !isAdmin) return;
      replaceBlockIdRef.current = mode === "video" ? null : replaceBlockId;
      videoUploadBlockIdRef.current = mode === "video" ? replaceBlockId : null;
      input.multiple = replaceBlockId === null && mode !== "video";
      input.accept =
        mode === "image"
          ? "image/*"
          : mode === "video"
            ? "video/*,.mp4,.webm,.mov,.mkv"
            : "image/*,video/*,.pdf,.pkt,.rsc,.backup,.conf,.cfg,.py,.sh,.json,.yaml,.yml,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.md,.csv,.zip,.rar,.7z,.tar.gz";
      input.click();
    },
    [isAdmin]
  );

  const insertBlockFromCatalog = useCallback(
    (blockType: BlockCatalogActionId, afterBlockId: string | null) => {
      if (!isAdmin) return;
      setInsertMenuBlockId(null);

      if (blockType === "image") {
        appendImagesTargetRef.current = null;
        replaceImageItemRef.current = null;
        insertAfterBlockIdRef.current = afterBlockId;
        openFilePicker("image", null);
        return;
      }
      if (blockType === "driveAttachment") {
        if (isGDriveConfigured()) {
          appendImagesTargetRef.current = null;
          replaceImageItemRef.current = null;
          insertAfterBlockIdRef.current = afterBlockId;
          openFilePicker("all", null);
          return;
        }
      }

      const newBlock = buildBlockFromCatalog(blockType);
      const current = blocksRef.current;
      const targetIdx = afterBlockId
        ? current.findIndex((b) => b.id === afterBlockId)
        : -1;
      const next =
        targetIdx >= 0
          ? [...current.slice(0, targetIdx + 1), newBlock, ...current.slice(targetIdx + 1)]
          : [...current, newBlock];

      commitBlocks(next);
      setEditingBlockId(newBlock.id);
    },
    [isAdmin, commitBlocks, openFilePicker]
  );

  // Listen to "+ Tambah Blok", showcase generator, and clear-all actions from WorkspaceShell.
  useEffect(() => {
    if (!isAdmin) return;

    function onAddBlock(event: Event) {
      const blockType = (event as CustomEvent<{ blockType?: BlockCatalogActionId }>).detail
        ?.blockType;
      if (!blockType) return;
      insertBlockFromCatalog(blockType, null);
    }

    function onInsertShowcase() {
      const showcase = buildAllBlocksShowcase();
      const current = blocksRef.current;
      const isSingleEmptyParagraph =
        current.length === 1 &&
        current[0]?.type === "paragraph" &&
        !(current[0]?.text ?? "").trim();
      const next = isSingleEmptyParagraph ? showcase : [...current, ...showcase];
      commitBlocks(next);
      setEditingBlockId(null);
      onNotify?.("Template uji semua blok berhasil disisipkan.");
    }

    function onClearAllBlocks() {
      commitBlocks([]);
      setEditingBlockId(null);
      onNotify?.("Seluruh blok di halaman ini telah dikosongkan.");
    }

    function onInsertCustomBlock(event: Event) {
      const customBlock = (event as CustomEvent<{ block?: EditorBlock }>).detail?.block;
      if (!customBlock) return;
      const current = blocksRef.current;
      const isSingleEmptyParagraph =
        current.length === 1 &&
        current[0]?.type === "paragraph" &&
        !(current[0]?.text ?? "").trim();
      const next = isSingleEmptyParagraph ? [customBlock] : [...current, customBlock];
      commitBlocks(next, true);
      setEditingBlockId(null);
      onNotify?.("Hasil perhitungan berhasil disisipkan ke halaman aktif.");
    }

    function onInsertAiBlocks(event: Event) {
      const detail = (
        event as CustomEvent<{ blocks?: EditorBlock[]; afterBlockId?: string | null }>
      ).detail;
      const incoming = detail?.blocks;
      if (!incoming || incoming.length === 0) return;

      const current = blocksRef.current;
      let next: EditorBlock[];
      const afterIdx = detail?.afterBlockId
        ? current.findIndex((b) => b.id === detail.afterBlockId)
        : -1;

      if (afterIdx >= 0) {
        next = [
          ...current.slice(0, afterIdx + 1),
          ...incoming,
          ...current.slice(afterIdx + 1),
        ];
      } else {
        const isSingleEmptyParagraph =
          current.length === 1 &&
          current[0]?.type === "paragraph" &&
          !(current[0]?.text ?? "").trim();
        next = isSingleEmptyParagraph ? incoming : [...current, ...incoming];
      }

      commitBlocks(next, true);
      setEditingBlockId(null);
      onNotify?.(`${incoming.length} blok catatan AI berhasil dirapikan & disisipkan.`);
    }

    window.addEventListener("shanz:add-editor-block", onAddBlock);
    window.addEventListener("shanz:insert-showcase-blocks", onInsertShowcase);
    window.addEventListener("shanz:clear-editor-blocks", onClearAllBlocks);
    window.addEventListener("shanz:insert-custom-block", onInsertCustomBlock);
    window.addEventListener("shanz:insert-ai-blocks", onInsertAiBlocks);
    return () => {
      window.removeEventListener("shanz:add-editor-block", onAddBlock);
      window.removeEventListener("shanz:insert-showcase-blocks", onInsertShowcase);
      window.removeEventListener("shanz:clear-editor-blocks", onClearAllBlocks);
      window.removeEventListener("shanz:insert-custom-block", onInsertCustomBlock);
      window.removeEventListener("shanz:insert-ai-blocks", onInsertAiBlocks);
    };
  }, [isAdmin, insertBlockFromCatalog, commitBlocks, onNotify]);

  // Close block toolbar popovers ("+ Sisipkan" & "Sesuaikan Otomatis") on Escape or outside click.
  useEffect(() => {
    if (!insertMenuBlockId && !autoLayoutBlockId) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setInsertMenuBlockId(null);
        setAutoLayoutBlockId(null);
      }
    }
    function onPointerDown(event: MouseEvent) {
      if (
        insertMenuRef.current &&
        !insertMenuRef.current.contains(event.target as Node)
      ) {
        setInsertMenuBlockId(null);
        setAutoLayoutBlockId(null);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("mousedown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("mousedown", onPointerDown);
    };
  }, [insertMenuBlockId, autoLayoutBlockId]);

  // Close floating selection toolbar on Escape or outside click.
  useEffect(() => {
    if (!selectionToolbar.open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setSelectionToolbar((prev) => ({
          ...prev,
          open: false,
          colorMenuOpen: false,
          linkInputOpen: false,
        }));
      }
    }
    function onPointerDown(event: MouseEvent) {
      const target = event.target as Node;
      if (
        toolbarRef.current &&
        !toolbarRef.current.contains(target) &&
        containerRef.current &&
        !containerRef.current.contains(target)
      ) {
        setSelectionToolbar((prev) => ({
          ...prev,
          open: false,
          colorMenuOpen: false,
          linkInputOpen: false,
        }));
      }
    }
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("mousedown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("mousedown", onPointerDown);
    };
  }, [selectionToolbar.open]);

  // Guest local text highlight selection listener.
  useEffect(() => {
    if (isAdmin) return;
    function handleMouseUp() {
      const sel = window.getSelection();
      const text = sel?.toString().trim() ?? "";
      if (
        !text ||
        !sel?.rangeCount ||
        !containerRef.current?.contains(sel.anchorNode)
      ) {
        setGuestSelection((prev) => (prev.open ? { ...prev, open: false } : prev));
        return;
      }
      const rect = sel.getRangeAt(0).getBoundingClientRect();
      const cRect = containerRef.current.getBoundingClientRect();
      setGuestSelection({
        open: true,
        text,
        top: Math.max(0, rect.top - cRect.top - 44),
        left: Math.max(0, Math.min(rect.left - cRect.left, Math.max(0, cRect.width - 240))),
        savedFeedback: false,
      });
    }
    document.addEventListener("mouseup", handleMouseUp);
    return () => document.removeEventListener("mouseup", handleMouseUp);
  }, [isAdmin]);

  const handleConfirmDriveUpload = useCallback(
    async (folderId: string | undefined, renamedFileNames: string[]) => {
      if (!isAdmin || pendingUploadFiles.length === 0) return;
      setUploadingDrive(true);
      setModalUploadError(null);
      try {
        let nextBlocks = [...blocksRef.current];
        const replaceId = replaceBlockIdRef.current;
        const videoTargetId = videoUploadBlockIdRef.current;
        const appendTarget = appendImagesTargetRef.current;
        const replaceImgItem = replaceImageItemRef.current;
        const insertAfterId = insertAfterBlockIdRef.current;
        let insertCursor = insertAfterId
          ? nextBlocks.findIndex((b) => b.id === insertAfterId)
          : -1;

        const uploadedImages: ImageBlockItem[] = [];

        for (let i = 0; i < pendingUploadFiles.length; i++) {
          const file = pendingUploadFiles[i]!;
          const customName = renamedFileNames[i] || file.name;
          setUploadProgress(`Mengunggah ${i + 1}/${pendingUploadFiles.length}...`);
          const uploaded = await uploadMediaViaOAuth(file, folderId, customName);

          if (videoTargetId && i === 0) {
            const driveVideoUrl =
              uploaded.webViewLink ?? `https://drive.google.com/file/d/${uploaded.id}/view`;
            nextBlocks = nextBlocks.map((b) =>
              b.id === videoTargetId
                ? { ...b, fileId: uploaded.id, url: driveVideoUrl, caption: b.caption || uploaded.name }
                : b
            );
            continue;
          }

          if (file.type.startsWith("image/")) {
            const safeSrc = sanitizeImageUrl(uploaded.previewUrl);
            if (!safeSrc) throw new Error("URL pratinjau gambar tidak valid.");
            uploadedImages.push({
              id: crypto.randomUUID(),
              fileId: uploaded.id,
              src: safeSrc,
              alt: uploaded.name,
              caption: "",
              width: "100%",
            });
          } else {
            const safeUrl = sanitizeSafeUrl(uploaded.webViewLink ?? uploaded.previewUrl);
            if (!safeUrl) throw new Error("URL lampiran tidak valid.");
            const attachmentBlock: EditorBlock = {
              id: replaceId && i === 0 ? replaceId : crypto.randomUUID(),
              type: "driveAttachment",
              fileId: uploaded.id,
              name: uploaded.name,
              size: file.size,
              mimeType: file.type,
              url: safeUrl,
            };
            if (replaceId && i === 0) {
              nextBlocks = nextBlocks.map((b) => (b.id === replaceId ? attachmentBlock : b));
            } else if (insertCursor >= 0) {
              insertCursor += 1;
              nextBlocks.splice(insertCursor, 0, attachmentBlock);
            } else {
              nextBlocks.push(attachmentBlock);
            }
          }
        }

        if (uploadedImages.length > 0) {
          if (replaceImgItem) {
            const replacement = uploadedImages[0]!;
            nextBlocks = nextBlocks.map((b) => {
              if (b.id !== replaceImgItem.blockId) return b;
              const current = normalizeBlockImages(b);
              const updated =
                current.length === 0
                  ? [
                      {
                        ...replacement,
                        caption: b.caption ?? "",
                        alt: replacement.alt || b.alt || "Gambar",
                      },
                    ]
                  : current.map((it) =>
                      it.id === replaceImgItem.itemId
                        ? {
                            ...it,
                            fileId: replacement.fileId,
                            src: replacement.src,
                            alt: replacement.alt,
                          }
                        : it
                    );
              return {
                ...b,
                images: updated,
                src: updated[0]?.src ?? b.src,
                fileId: updated[0]?.fileId ?? b.fileId,
                alt: updated[0]?.alt ?? b.alt,
              };
            });
          } else if (appendTarget) {
            nextBlocks = nextBlocks.map((b) => {
              if (b.id !== appendTarget.blockId) return b;
              const current = normalizeBlockImages(b);
              const merged = [
                ...current,
                ...uploadedImages.slice(0, appendTarget.maxAdd),
              ].slice(0, 4);
              return {
                ...b,
                images: merged,
                src: merged[0]?.src ?? b.src,
                fileId: merged[0]?.fileId ?? b.fileId,
              };
            });
          } else {
            for (let chunkStart = 0; chunkStart < uploadedImages.length; chunkStart += 4) {
              const chunk = uploadedImages.slice(chunkStart, chunkStart + 4);
              const newImgBlock: EditorBlock = {
                id: crypto.randomUUID(),
                type: "image",
                fileId: chunk[0]!.fileId,
                src: chunk[0]!.src,
                alt: chunk[0]!.alt,
                width: "100%",
                align: "center",
                gridMode: "auto",
                verticalAlign: "top",
                images: chunk,
              };
              if (insertCursor >= 0) {
                insertCursor += 1;
                nextBlocks.splice(insertCursor, 0, newImgBlock);
              } else {
                nextBlocks.push(newImgBlock);
              }
            }
          }
        }

        commitBlocks(nextBlocks);
        const count = pendingUploadFiles.length;
        replaceBlockIdRef.current = null;
        videoUploadBlockIdRef.current = null;
        appendImagesTargetRef.current = null;
        replaceImageItemRef.current = null;
        insertAfterBlockIdRef.current = null;
        setPendingUploadFiles([]);
        onNotify?.(
          count === 1
            ? "1 file berhasil diunggah ke Google Drive."
            : `${count} file berhasil diunggah ke Google Drive.`
        );
      } catch (error) {
        setModalUploadError(
          error instanceof Error ? error.message : "Gagal mengunggah file ke Google Drive."
        );
      } finally {
        setUploadingDrive(false);
        setUploadProgress(null);
      }
    },
    [isAdmin, pendingUploadFiles, commitBlocks, onNotify]
  );

  function updateBlock(blockId: string, patch: Partial<EditorBlock>, immediate = false) {
    commitBlocks(
      blocksRef.current.map((b) => (b.id === blockId ? { ...b, ...patch } : b)),
      immediate
    );
  }

  function setToggleOpenState(blockId: string, nextOpen: boolean) {
    const next = blocks.map((b) => (b.id === blockId ? { ...b, open: nextOpen } : b));
    if (isAdmin) {
      commitBlocks(next);
    } else {
      // Visitors studying exercises can toggle locally without attempting cloud writes.
      setBlocks(next);
    }
  }

  function setAllTogglesOpen(nextOpen: boolean) {
    const next = blocks.map((b) =>
      b.type === "toggle" ? { ...b, open: nextOpen } : b
    );
    if (isAdmin) {
      commitBlocks(next);
    } else {
      setBlocks(next);
    }
  }

  function applySmartTableLayout(block: EditorBlock, preset: SmartTablePreset) {
    const patch = computeSmartTablePatch(block, preset);
    updateBlock(block.id, patch);
    setAutoLayoutBlockId(null);
    const label =
      preset === "autoFit"
        ? "Tabel dirapikan otomatis sesuai panjang konten."
        : preset === "equal"
          ? "Lebar semua kolom dibagi sama rata (100%)."
          : "Tabel diubah ke Mode Padat / Kompak.";
    onNotify?.(label);
  }

  function reorderBlockByIds(dragId: string, dropId: string) {
    if (dragId === dropId) return;
    const fromIdx = blocks.findIndex((b) => b.id === dragId);
    const toIdx = blocks.findIndex((b) => b.id === dropId);
    if (fromIdx === -1 || toIdx === -1) return;
    const next = [...blocks];
    const [moved] = next.splice(fromIdx, 1);
    if (!moved) return;
    next.splice(toIdx, 0, moved);
    commitBlocks(next);
  }

  function moveBlock(index: number, direction: "up" | "down") {
    const targetIdx = direction === "up" ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= blocks.length) return;
    const next = [...blocks];
    const [moved] = next.splice(index, 1);
    if (!moved) return;
    next.splice(targetIdx, 0, moved);
    commitBlocks(next);
  }

  function duplicateBlock(index: number) {
    const source = blocks[index];
    if (!source) return;
    const copy: EditorBlock = {
      ...source,
      id: crypto.randomUUID(),
      items: source.items?.map((item) => ({ ...item, id: crypto.randomUUID() })),
      images: source.images?.map((img) => ({ ...img, id: crypto.randomUUID() })),
      rows: source.rows?.map((row) => [...row]),
      colWidths: source.colWidths ? [...source.colWidths] : undefined,
      platforms: source.platforms ? { ...source.platforms } : undefined,
      diffData: source.diffData ? { ...source.diffData } : undefined,
      asciiData: source.asciiData ? { ...source.asciiData } : undefined,
      diagnosticSteps: source.diagnosticSteps?.map((s) => ({
        ...s,
        id: crypto.randomUUID(),
      })),
      mikrotikData: source.mikrotikData
        ? {
            ...source.mikrotikData,
            params: source.mikrotikData.params.map((p) => ({
              ...p,
              id: crypto.randomUUID(),
            })),
          }
        : undefined,
    };
    const next = [...blocks.slice(0, index + 1), copy, ...blocks.slice(index + 1)];
    commitBlocks(next);
  }

  function deleteBlock(index: number) {
    const removed = blocks[index];
    const next = blocks.filter((_, i) => i !== index);
    commitBlocks(next);
    if (removed && editingBlockId === removed.id) {
      setEditingBlockId(next[Math.max(0, index - 1)]?.id ?? null);
    }
    setSelectionToolbar((prev) =>
      prev.open ? { ...prev, open: false, colorMenuOpen: false, linkInputOpen: false } : prev
    );
  }

  function checkWikiMentionTrigger(blockId: string, el: HTMLTextAreaElement) {
    const caret = el.selectionStart;
    if (caret !== el.selectionEnd) {
      if (mentionMenu.open) setMentionMenu((prev) => ({ ...prev, open: false }));
      return;
    }
    const beforeCaret = el.value.slice(0, caret);
    const match = /\[\[([^[\]\n]*)$/.exec(beforeCaret);
    if (match) {
      setMentionMenu({
        open: true,
        blockId,
        query: match[1] ?? "",
        triggerStart: match.index,
        cursorEnd: caret,
        selectedIndex: 0,
      });
    } else if (mentionMenu.open) {
      setMentionMenu((prev) => ({ ...prev, open: false }));
    }
  }

  function insertWikiMention(targetPage: WorkspacePage) {
    const targetBlock = blocks.find((b) => b.id === mentionMenu.blockId);
    if (!targetBlock) return;
    const text = targetBlock.text ?? "";
    const mentionMarkup = `[[${targetPage.id}|${targetPage.title}]]`;
    const updated = `${text.slice(0, mentionMenu.triggerStart)}${mentionMarkup}${text.slice(mentionMenu.cursorEnd)}`;
    updateBlock(targetBlock.id, { text: updated });
    setMentionMenu((prev) => ({ ...prev, open: false, query: "" }));
  }

  function handleTextareaSelect(blockId: string, el: HTMLTextAreaElement) {
    checkWikiMentionTrigger(blockId, el);
    const start = el.selectionStart;
    const end = el.selectionEnd;
    if (start === end || !containerRef.current) {
      setSelectionToolbar((prev) =>
        prev.open ? { ...prev, open: false, colorMenuOpen: false, linkInputOpen: false } : prev
      );
      return;
    }
    const cRect = containerRef.current.getBoundingClientRect();
    const elRect = el.getBoundingClientRect();
    setSelectionToolbar({
      open: true,
      blockId,
      start,
      end,
      top: Math.max(0, elRect.top - cRect.top - 44),
      left: Math.max(0, Math.min(elRect.left - cRect.left, Math.max(0, cRect.width - 300))),
      colorMenuOpen: false,
      linkInputOpen: false,
      linkUrl: "",
    });
  }

  function applySelectionWrap(prefix: string, suffix: string) {
    const target = blocks.find((b) => b.id === selectionToolbar.blockId);
    if (!target) return;
    const text = target.text ?? "";
    const { start, end } = selectionToolbar;
    const selected = text.slice(start, end);
    if (!selected) return;
    const updated = `${text.slice(0, start)}${prefix}${selected}${suffix}${text.slice(end)}`;
    updateBlock(target.id, { text: updated });
    setSelectionToolbar((prev) => ({
      ...prev,
      open: false,
      colorMenuOpen: false,
      linkInputOpen: false,
      linkUrl: "",
    }));
  }

  function applySelectionColor(hex: string | null) {
    const target = blocks.find((b) => b.id === selectionToolbar.blockId);
    if (!target) return;
    const text = target.text ?? "";
    let { start, end } = selectionToolbar;
    let selected = text.slice(start, end);
    if (!selected) return;

    // Unwrap enclosing [color:#...]...[/color] if user selected inner text.
    const before = text.slice(0, start);
    const after = text.slice(end);
    const openMatch = /\[color:#[0-9a-fA-F]{3,8}\]$/.exec(before);
    if (openMatch && after.startsWith("[/color]")) {
      start -= openMatch[0].length;
      end += "[/color]".length;
      selected = text.slice(start, end);
    }

    const stripped = selected.replace(/\[color:#[0-9a-fA-F]{3,8}\]/g, "").replace(/\[\/color\]/g, "");
    const replacement = hex ? `[color:${hex}]${stripped}[/color]` : stripped;
    const updated = `${text.slice(0, start)}${replacement}${text.slice(end)}`;
    updateBlock(target.id, { text: updated });
    setSelectionToolbar((prev) => ({
      ...prev,
      open: false,
      colorMenuOpen: false,
      linkInputOpen: false,
      linkUrl: "",
    }));
  }

  function applySelectionSuperscript() {
    const target = blocks.find((b) => b.id === selectionToolbar.blockId);
    if (!target) return;
    const text = target.text ?? "";
    const { start, end } = selectionToolbar;
    if (start === end) return;
    const result = toggleSuperscriptSelection(text, start, end);
    updateBlock(target.id, { text: result.text });
    setSelectionToolbar((prev) => ({
      ...prev,
      open: false,
      colorMenuOpen: false,
      linkInputOpen: false,
      linkUrl: "",
    }));
  }

  function applySelectionLink() {
    const safeHref = normalizeAndSanitizeUrl(selectionToolbar.linkUrl);
    if (!safeHref) {
      setUploadError("Tautan tidak valid. Masukkan domain atau URL https://.");
      return;
    }
    setUploadError(null);
    applySelectionWrap("[", `](${safeHref})`);
  }

  const handleJumpToHeading = useCallback((headingIndex: number) => {
    const els = containerRef.current?.querySelectorAll("[data-heading-block]");
    els?.[headingIndex]?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  return (
    <div
      ref={containerRef}
      onPaste={(e) => {
        if (!isAdmin) return;
        const files = e.clipboardData?.files;
        if (files && files.length > 0) {
          e.preventDefault();
          queueFilesForDrive(Array.from(files));
        }
      }}
      onDragOver={(e) => {
        if (isAdmin && e.dataTransfer.types.includes("Files")) e.preventDefault();
      }}
      onDrop={(e) => {
        if (!isAdmin) return;
        if (e.dataTransfer.types.includes("application/x-shanz-block-id")) return;
        const files = e.dataTransfer?.files;
        if (files && files.length > 0) {
          e.preventDefault();
          queueFilesForDrive(Array.from(files));
        }
      }}
      className={`relative ${fontClass} ${textSizeClass}`}
    >
      <input
        ref={fileInputRef}
        id={`editor-file-upload-${page.id}`}
        name="editor-file-upload"
        type="file"
        multiple
        aria-label="Unggah gambar atau lampiran ke Google Drive"
        accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.md,.csv,.zip,.rar,.7z,.tar.gz"
        onChange={(e) => {
          const fileList = e.target.files ? Array.from(e.target.files) : [];
          e.target.value = "";
          if (fileList.length > 0) queueFilesForDrive(fileList);
        }}
        className="hidden"
      />

      {uploadError && (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2 rounded-[6px] border border-[var(--danger)] bg-[var(--danger-bg)] px-3 py-2 text-xs text-[var(--danger)]"
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span>{uploadError}</span>
        </div>
      )}

      {blocks.length === 0 ? (
        <div className="py-12 text-center">
          <p className="text-sm text-[var(--text-secondary)]">
            Belum ada blok materi di halaman ini.
          </p>
          {isAdmin && onOpenAiPaste && (
            <div className="print-hidden mt-4 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => onOpenAiPaste(null)}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[8px] border border-[var(--accent)]/35 bg-[var(--accent)]/10 px-3.5 text-xs font-medium text-[var(--accent)] transition-colors hover:border-[var(--accent)]/60 hover:bg-[var(--accent)]/15"
              >
                <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>Tempel Catatan AI</span>
              </button>
              <button
                type="button"
                onClick={() => insertBlockFromCatalog("paragraph", null)}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
              >
                <Plus className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
                <span>Mulai Tulis Paragraf</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4 pt-10 sm:pt-7">
          {(() => {
            const toggleBlocks = blocks.filter((b) => b.type === "toggle");
            if (toggleBlocks.length <= 1) return null;
            const allOpen = toggleBlocks.every((b) => b.open ?? true);
            return (
              <div className="print-hidden flex items-center justify-end">
                <button
                  type="button"
                  onClick={() => setAllTogglesOpen(!allOpen)}
                  aria-label={
                    allOpen
                      ? "Tutup semua blok toggle di halaman ini"
                      : "Buka semua blok toggle di halaman ini"
                  }
                  className="inline-flex min-h-[32px] items-center gap-1.5 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent)]/50 hover:bg-[var(--bg-hover)]"
                >
                  {allOpen ? (
                    <ChevronRight className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
                  )}
                  <span>
                    {allOpen
                      ? `Tutup Semua Toggle (${toggleBlocks.length})`
                      : `Buka Semua Toggle (${toggleBlocks.length})`}
                  </span>
                </button>
              </div>
            );
          })()}
          {blocks.map((block, index) => {
            const isEditing = isAdmin && editingBlockId === block.id;
            const isHeading =
              block.type === "heading1" ||
              block.type === "heading2" ||
              block.type === "heading3";
            const isTextBlock =
              block.type === "paragraph" ||
              isHeading ||
              block.type === "bulletList" ||
              block.type === "orderedList" ||
              block.type === "quote" ||
              block.type === "callout";

            return (
              <div
                key={block.id}
                data-block-id={block.id}
                  data-heading-block={isHeading ? "true" : undefined}
                  draggable={isAdmin && block.type === "image"}
                  onDragStart={(e) => {
                    if (!isAdmin || block.type !== "image") return;
                    e.dataTransfer.setData("application/x-shanz-block-id", block.id);
                    e.dataTransfer.effectAllowed = "move";
                  }}
                  onDragOver={(e) => {
                    if (
                      isAdmin &&
                      e.dataTransfer.types.includes("application/x-shanz-block-id")
                    ) {
                      e.preventDefault();
                      setDragOverBlockId(block.id);
                    }
                  }}
                  onDragLeave={() => {
                    if (dragOverBlockId === block.id) setDragOverBlockId(null);
                  }}
                  onDrop={(e) => {
                    const draggedId = e.dataTransfer.getData(
                      "application/x-shanz-block-id"
                    );
                    if (!draggedId) return;
                    e.preventDefault();
                    e.stopPropagation();
                    setDragOverBlockId(null);
                    reorderBlockByIds(draggedId, block.id);
                  }}
                  onDragEnd={() => setDragOverBlockId(null)}
                  className={`group/block relative scroll-mt-16 rounded-[6px] transition-colors ${
                    dragOverBlockId === block.id
                      ? "ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--bg-canvas)]"
                      : ""
                  }`}
                >
                {isAdmin && (
                  <div
                    ref={
                      insertMenuBlockId === block.id || autoLayoutBlockId === block.id
                        ? insertMenuRef
                        : undefined
                    }
                    role="toolbar"
                    aria-label="Kontrol blok"
                    className={`absolute -top-9 right-0 z-30 inline-flex max-w-[calc(100vw-1.5rem)] items-center gap-0.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/95 px-1 py-0.5 shadow-sm backdrop-blur-sm transition-opacity before:absolute before:-bottom-2 before:inset-x-0 before:h-2 before:content-[''] sm:-top-7 ${
                      isEditing ||
                      insertMenuBlockId === block.id ||
                      autoLayoutBlockId === block.id
                        ? "pointer-events-auto opacity-100"
                        : "pointer-events-none opacity-0 group-hover/block:pointer-events-auto group-hover/block:opacity-100 group-focus-within/block:pointer-events-auto group-focus-within/block:opacity-100"
                    }`}
                  >
                    {(block.type === "table" || block.type === "ipTable") && (
                      <>
                        <button
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => {
                            setInsertMenuBlockId(null);
                            setAutoLayoutBlockId((prev) =>
                              prev === block.id ? null : block.id
                            );
                          }}
                          aria-haspopup="menu"
                          aria-expanded={autoLayoutBlockId === block.id}
                          aria-label="Sesuaikan Otomatis tata letak tabel"
                          title="Sesuaikan Otomatis (Auto-Fit, Bagi Rata, Mode Kompak)"
                          className={`inline-flex h-6 shrink-0 items-center gap-1 rounded-[4px] px-1.5 text-[11px] font-medium transition-colors ${
                            autoLayoutBlockId === block.id
                              ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                              : "text-[var(--accent)] hover:bg-[var(--bg-hover)]"
                          }`}
                        >
                          <Wand2 className="h-3 w-3 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                          <span className="hidden min-[390px]:inline">Sesuaikan Otomatis</span>
                          <span className="min-[390px]:hidden">Otomatis</span>
                        </button>
                        <span aria-hidden="true" className="mx-0.5 h-3.5 w-px bg-[var(--border-subtle)]" />
                      </>
                    )}
                    <button
                      type="button"
                      disabled={index === 0}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => moveBlock(index, "up")}
                      aria-label="Geser ke atas"
                      title="Geser ke atas"
                      className="flex h-8 w-8 items-center justify-center rounded-[4px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-30 sm:h-6 sm:w-6"
                    >
                      <ArrowUp className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={index === blocks.length - 1}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => moveBlock(index, "down")}
                      aria-label="Geser ke bawah"
                      title="Geser ke bawah"
                      className="flex h-8 w-8 items-center justify-center rounded-[4px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-30 sm:h-6 sm:w-6"
                    >
                      <ArrowDown className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => duplicateBlock(index)}
                      aria-label="Duplikat blok"
                      title="Duplikat blok"
                      className="flex h-8 w-8 items-center justify-center rounded-[4px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] sm:h-6 sm:w-6"
                    >
                      <Copy className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        setAutoLayoutBlockId(null);
                        setInsertMenuBlockId((prev) =>
                          prev === block.id ? null : block.id
                        );
                      }}
                      aria-label="Sisipkan blok di bawah"
                      aria-expanded={insertMenuBlockId === block.id}
                      title="Sisipkan blok di bawah"
                      className={`flex h-8 w-8 items-center justify-center rounded-[4px] transition-colors sm:h-6 sm:w-6 ${
                        insertMenuBlockId === block.id
                          ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                          : "text-[var(--accent)] hover:bg-[var(--bg-hover)]"
                      }`}
                    >
                      <Plus className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => deleteBlock(index)}
                      aria-label="Hapus blok"
                      title="Hapus blok"
                      className="flex h-8 w-8 items-center justify-center rounded-[4px] text-[var(--text-secondary)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger)] sm:h-6 sm:w-6"
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    </button>

                    {autoLayoutBlockId === block.id &&
                      (block.type === "table" || block.type === "ipTable") && (
                        <>
                          <div
                            aria-hidden="true"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => setAutoLayoutBlockId(null)}
                            className="fixed inset-0 z-40 bg-black/45 backdrop-blur-[1px] sm:hidden"
                          />
                          <div
                            role="menu"
                            aria-label="Pilihan Sesuaikan Otomatis Tabel"
                            className="pb-safe fixed inset-x-0 bottom-0 z-50 flex max-h-[60dvh] w-full flex-col overflow-hidden rounded-t-2xl border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 shadow-2xl sm:absolute sm:inset-auto sm:right-0 sm:top-7 sm:z-40 sm:max-h-none sm:w-72 sm:max-w-[calc(100vw-2rem)] sm:rounded-[10px] sm:border sm:p-2 sm:shadow-xl"
                          >
                            <div className="flex shrink-0 items-center justify-between border-b border-[var(--border-subtle)] px-1 pb-1.5">
                              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-primary)]">
                                <Wand2 className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
                                <span>Sesuaikan Otomatis Tabel</span>
                              </span>
                              <button
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => setAutoLayoutBlockId(null)}
                                aria-label="Tutup menu sesuaikan otomatis"
                                className="flex h-6 w-6 items-center justify-center rounded-[5px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                              >
                                <X className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                              </button>
                            </div>

                            <ul className="mt-1.5 space-y-1">
                              {[
                                {
                                  preset: "autoFit" as SmartTablePreset,
                                  label: "Rapikan Otomatis (Auto-Fit)",
                                  desc: "Lebar kolom otomatis menyesuaikan panjang teks tiap kolom",
                                  Icon: Wand2,
                                },
                                {
                                  preset: "equal" as SmartTablePreset,
                                  label: "Bagi Rata Kolom (Equal Width)",
                                  desc: "Bagi semua kolom sama rata pas 100% lebar halaman",
                                  Icon: Columns3,
                                },
                                {
                                  preset: "compact" as SmartTablePreset,
                                  label: "Mode Padat / Kompak (Compact Fit)",
                                  desc: "Font & padding rapat agar tabel 8-12 kolom tampil utuh",
                                  Icon: Minimize2,
                                },
                              ].map(({ preset, label, desc, Icon }) => {
                                const isActive = block.tableLayoutMode === preset;
                                return (
                                  <li key={preset}>
                                    <button
                                      type="button"
                                      role="menuitem"
                                      onMouseDown={(e) => e.preventDefault()}
                                      onClick={() => applySmartTableLayout(block, preset)}
                                      className={`flex min-h-[44px] w-full items-start gap-2.5 rounded-[7px] px-2.5 py-2 text-left text-xs transition-colors hover:bg-[var(--bg-hover)] sm:min-h-[38px] sm:py-1.5 ${
                                        isActive
                                          ? "bg-[var(--bg-active)]/70 ring-1 ring-[var(--accent)]/40"
                                          : ""
                                      }`}
                                    >
                                      <Icon
                                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent)]"
                                        strokeWidth={1.75}
                                        aria-hidden="true"
                                      />
                                      <span className="min-w-0 flex-1">
                                        <span className="flex items-center justify-between gap-1.5 font-medium text-[var(--text-primary)]">
                                          <span>{label}</span>
                                          {isActive && (
                                            <span className="shrink-0 rounded-full bg-[var(--accent)]/15 px-1.5 py-0.5 text-[9px] font-semibold text-[var(--accent)]">
                                              Aktif
                                            </span>
                                          )}
                                        </span>
                                        <span className="mt-0.5 block text-[10.5px] leading-snug text-[var(--text-secondary)]">
                                          {desc}
                                        </span>
                                      </span>
                                    </button>
                                  </li>
                                );
                              })}
                            </ul>
                          </div>
                        </>
                      )}

                    {insertMenuBlockId === block.id && (
                      <>
                        <div
                          aria-hidden="true"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => setInsertMenuBlockId(null)}
                          className="fixed inset-0 z-40 bg-black/45 backdrop-blur-[1px] sm:hidden"
                        />
                        <div
                          role="menu"
                          aria-label="Sisipkan blok di bawah"
                          className="pb-safe fixed inset-x-0 bottom-0 z-50 flex max-h-[60dvh] w-full flex-col overflow-hidden rounded-t-2xl border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 shadow-2xl sm:absolute sm:inset-auto sm:right-0 sm:top-7 sm:z-40 sm:max-h-none sm:w-72 sm:max-w-[calc(100vw-2rem)] sm:rounded-[10px] sm:border sm:p-2 sm:shadow-xl"
                        >
                          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-1 pb-2 sm:px-2 sm:pb-1.5">
                            <p className="text-xs font-semibold text-[var(--text-primary)] sm:text-[11px] sm:font-medium">
                              Sisipkan blok di bawah
                            </p>
                            <button
                              type="button"
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() => setInsertMenuBlockId(null)}
                              aria-label="Tutup menu sisipkan blok"
                              className="flex h-7 w-7 items-center justify-center rounded-[6px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] sm:hidden"
                            >
                              <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                            </button>
                          </div>
                          <div className="mt-1.5 min-h-0 flex-1 space-y-2 overflow-y-auto sm:max-h-72">
                            {onOpenAiPaste && (
                              <button
                                type="button"
                                role="menuitem"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => {
                                  setInsertMenuBlockId(null);
                                  onOpenAiPaste(block.id);
                                }}
                                className="flex min-h-[40px] w-full items-center gap-2.5 rounded-[6px] border border-[var(--accent)]/25 bg-[var(--accent)]/[0.08] px-2 py-1.5 text-left text-xs text-[var(--text-primary)] transition-colors hover:bg-[var(--accent)]/15 sm:min-h-[34px] sm:py-1"
                              >
                                <Sparkles
                                  className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]"
                                  strokeWidth={1.75}
                                  aria-hidden="true"
                                />
                                <span className="min-w-0 flex-1">
                                  <span className="block font-medium text-[var(--accent)]">
                                    Tempel Catatan AI
                                  </span>
                                  <span className="block truncate text-[10px] text-[var(--text-secondary)]">
                                    Konversi Markdown AI menjadi blok rapi
                                  </span>
                                </span>
                              </button>
                            )}
                            {BLOCK_MENU_GROUPS.map((group) => (
                              <div key={group.category}>
                                <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                                  {group.category}
                                </p>
                                <ul className="space-y-0.5">
                                  {group.items.map((item) => {
                                    const Icon = item.Icon;
                                    return (
                                      <li key={item.id}>
                                        <button
                                          type="button"
                                          role="menuitem"
                                          onMouseDown={(e) => e.preventDefault()}
                                          onClick={() =>
                                            insertBlockFromCatalog(item.id, block.id)
                                          }
                                          className="flex min-h-[40px] w-full items-center gap-2.5 rounded-[6px] px-2 py-1.5 text-left text-xs text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] sm:min-h-[34px] sm:py-1"
                                        >
                                          <Icon
                                            className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]"
                                            strokeWidth={1.75}
                                            aria-hidden="true"
                                          />
                                          <span className="min-w-0 flex-1">
                                            <span className="block font-medium">{item.label}</span>
                                            <span className="block truncate text-[10px] text-[var(--text-secondary)]">
                                              {item.description}
                                            </span>
                                          </span>
                                        </button>
                                      </li>
                                    );
                                  })}
                                </ul>
                              </div>
                            ))}
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                )}

                {isTextBlock && (() => {
                  const calloutTheme =
                    CALLOUT_THEMES.find((t) => t.key === (block.calloutTheme ?? "info")) ??
                    CALLOUT_THEMES[0]!;
                  const CalloutIcon = calloutTheme.Icon;
                  return (
                    <div
                      onClick={() => {
                        if (isAdmin && !isEditing) setEditingBlockId(block.id);
                      }}
                      className={
                        block.type === "quote"
                          ? "border-l-[3px] border-[var(--accent)] py-0.5 pl-4"
                          : block.type === "callout"
                            ? `flex items-start gap-3 rounded-[8px] border px-4 py-3 ${calloutTheme.boxClass}`
                            : ""
                      }
                    >
                      {block.type === "callout" && (
                        <div className="flex shrink-0 flex-col items-center gap-1.5 pt-0.5">
                          <CalloutIcon
                            className="h-4 w-4"
                            style={{ color: calloutTheme.color }}
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                          {isAdmin && (
                            <div className="flex items-center gap-1">
                              {CALLOUT_THEMES.map((t) => (
                                <button
                                  key={t.key}
                                  type="button"
                                  title={`Tema ${t.label}`}
                                  aria-label={`Ubah tema callout ke ${t.label}`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    updateBlock(block.id, { calloutTheme: t.key });
                                  }}
                                  className={`h-2.5 w-2.5 rounded-full transition-transform ${
                                    calloutTheme.key === t.key ? "scale-125 ring-1 ring-offset-1" : "opacity-60 hover:opacity-100"
                                  }`}
                                  style={{ backgroundColor: t.color }}
                                />
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                    <div className="min-w-0 flex-1">
                      {isEditing ? (
                        <AutoGrowTextarea
                          autoFocus
                          value={block.text ?? ""}
                          placeholder={TEXT_BLOCK_PLACEHOLDER[block.type] ?? ""}
                          ariaLabel={`Edit ${block.type}`}
                          className={TEXT_BLOCK_STYLE[block.type] ?? ""}
                          onChange={(val) => updateBlock(block.id, { text: val })}
                          onSelect={(el) => handleTextareaSelect(block.id, el)}
                          onBlur={(e) => {
                            if (
                              e.relatedTarget &&
                              toolbarRef.current?.contains(e.relatedTarget as Node)
                            ) {
                              return;
                            }
                            setSelectionToolbar((prev) =>
                              prev.open
                                ? { ...prev, open: false, colorMenuOpen: false, linkInputOpen: false }
                                : prev
                            );
                            if ((block.text ?? "").trim().length > 0) {
                              setEditingBlockId(null);
                            }
                            if (pendingCommitBlocksRef.current) {
                              flushCommitToParent(pendingCommitBlocksRef.current);
                            }
                          }}
                          onKeyDown={(e) => {
                            if (mentionMenu.open && mentionMenu.blockId === block.id) {
                              if (e.key === "Escape") {
                                e.preventDefault();
                                setMentionMenu((prev) => ({ ...prev, open: false }));
                                return;
                              }
                              if (e.key === "ArrowDown" && mentionCandidates.length > 0) {
                                e.preventDefault();
                                setMentionMenu((prev) => ({
                                  ...prev,
                                  selectedIndex:
                                    (prev.selectedIndex + 1) % mentionCandidates.length,
                                }));
                                return;
                              }
                              if (e.key === "ArrowUp" && mentionCandidates.length > 0) {
                                e.preventDefault();
                                setMentionMenu((prev) => ({
                                  ...prev,
                                  selectedIndex:
                                    (prev.selectedIndex - 1 + mentionCandidates.length) %
                                    mentionCandidates.length,
                                }));
                                return;
                              }
                              if (e.key === "Enter" && mentionCandidates[mentionMenu.selectedIndex]) {
                                e.preventDefault();
                                insertWikiMention(
                                  mentionCandidates[mentionMenu.selectedIndex]!
                                );
                                return;
                              }
                            }
                            if ((e.metaKey || e.ctrlKey) && e.key === ".") {
                              e.preventDefault();
                              const el = e.currentTarget;
                              const result = toggleSuperscriptSelection(
                                block.text ?? "",
                                el.selectionStart,
                                el.selectionEnd
                              );
                              updateBlock(block.id, { text: result.text });
                              requestAnimationFrame(() => {
                                el.focus();
                                el.setSelectionRange(result.caretStart, result.caretEnd);
                              });
                              return;
                            }
                            if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                              e.preventDefault();
                              setEditingBlockId(null);
                              return;
                            }
                            if (e.key === "Backspace" && (block.text ?? "").length === 0) {
                              e.preventDefault();
                              deleteBlock(index);
                              return;
                            }
                            if (
                              e.key === "Enter" &&
                              !e.shiftKey &&
                              block.type !== "bulletList" &&
                              block.type !== "orderedList" &&
                              block.type !== "callout"
                            ) {
                              e.preventDefault();
                              const nextBlock = createNewBlock("paragraph");
                              const nextList = [
                                ...blocks.slice(0, index + 1),
                                nextBlock,
                                ...blocks.slice(index + 1),
                              ];
                              commitBlocks(nextList);
                              setEditingBlockId(nextBlock.id);
                            }
                          }}
                        />
                      ) : block.type === "bulletList" ? (
                        <ul className="list-disc space-y-1 pl-6 leading-[1.7]">
                          {(block.text ?? "").split("\n").map((line, i) => (
                            <li key={i}>
                              <InlineText
                                text={line}
                                allPages={allPages}
                                onSelectPageById={onSelectPageById}
                              />
                            </li>
                          ))}
                        </ul>
                      ) : block.type === "orderedList" ? (
                        <ol className="list-decimal space-y-1 pl-6 leading-[1.7]">
                          {(block.text ?? "").split("\n").map((line, i) => (
                            <li key={i}>
                              <InlineText
                                text={line}
                                allPages={allPages}
                                onSelectPageById={onSelectPageById}
                              />
                            </li>
                          ))}
                        </ol>
                      ) : (
                        <div
                          className={`${TEXT_BLOCK_STYLE[block.type] ?? ""} ${
                            isAdmin ? "cursor-text" : ""
                          } min-h-[1.5em] break-words`}
                        >
                          {(block.text ?? "").trim() ? (
                            <InlineText
                              text={block.text ?? ""}
                              allPages={allPages}
                              onSelectPageById={onSelectPageById}
                            />
                          ) : (
                            <span className="text-[var(--text-secondary)]/55">
                              {isAdmin ? TEXT_BLOCK_PLACEHOLDER[block.type] : ""}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                  );
                })()}

                {block.type === "toggle" && (
                  <div className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setToggleOpenState(block.id, !(block.open ?? true))
                        }
                        aria-expanded={block.open ?? true}
                        aria-label={block.open ?? true ? "Tutup toggle" : "Buka toggle"}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[5px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                      >
                        {block.open ?? true ? (
                          <ChevronDown className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                        ) : (
                          <ChevronRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                        )}
                      </button>

                      {isAdmin ? (
                        <input
                          id={`toggle-summary-${block.id}`}
                          name={`toggle-summary-${block.id}`}
                          type="text"
                          autoComplete="off"
                          value={block.summary ?? ""}
                          onChange={(e) => updateBlock(block.id, { summary: e.target.value })}
                          placeholder="Judul toggle / soal..."
                          aria-label="Judul toggle"
                          className="min-w-0 flex-1 bg-transparent text-sm font-medium text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none"
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            setToggleOpenState(block.id, !(block.open ?? true))
                          }
                          className="min-w-0 flex-1 text-left text-sm font-medium text-[var(--text-primary)]"
                        >
                          {block.summary || "Detail"}
                        </button>
                      )}
                    </div>

                    {(block.open ?? true) && (
                      <div className="mt-2 border-l border-[var(--border-subtle)] pl-7 text-sm">
                        {isAdmin ? (
                          <AutoGrowTextarea
                            value={block.text ?? ""}
                            placeholder="Tulis isi atau jawaban di dalam toggle..."
                            ariaLabel="Isi toggle"
                            className="leading-[1.7]"
                            onChange={(val) => updateBlock(block.id, { text: val })}
                            onSelect={(el) => handleTextareaSelect(block.id, el)}
                            onBlur={() => {}}
                            onKeyDown={() => {}}
                          />
                        ) : (
                          <div className="leading-[1.7] text-[var(--text-primary)]">
                            <InlineText
                              text={block.text ?? ""}
                              allPages={allPages}
                              onSelectPageById={onSelectPageById}
                            />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {block.type === "todo" && (
                  <div className="space-y-1.5 py-0.5">
                    {(block.items ?? []).map((item, itemIdx) => (
                      <div key={item.id} className="flex items-start gap-2.5">
                        <input
                          id={`todo-check-${item.id}`}
                          name={`todo-check-${item.id}`}
                          type="checkbox"
                          checked={item.checked}
                          disabled={!isAdmin}
                          aria-label={item.text ? `Tandai selesai: ${item.text}` : `Tandai tugas ${itemIdx + 1}`}
                          onChange={(e) => {
                            const nextItems = (block.items ?? []).map((it) =>
                              it.id === item.id ? { ...it, checked: e.target.checked } : it
                            );
                            updateBlock(block.id, { items: nextItems });
                          }}
                          className="mt-1 h-4 w-4 shrink-0 accent-[var(--accent)]"
                        />
                        {isAdmin ? (
                          <input
                            id={`todo-text-${item.id}`}
                            name={`todo-text-${item.id}`}
                            type="text"
                            autoComplete="off"
                            aria-label={`Teks tugas ${itemIdx + 1}`}
                            value={item.text}
                            placeholder="Tulis tugas..."
                            onChange={(e) => {
                              const nextItems = (block.items ?? []).map((it) =>
                                it.id === item.id ? { ...it, text: e.target.value } : it
                              );
                              updateBlock(block.id, { items: nextItems });
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                const added = {
                                  id: crypto.randomUUID(),
                                  text: "",
                                  checked: false,
                                };
                                const cur = block.items ?? [];
                                updateBlock(block.id, {
                                  items: [
                                    ...cur.slice(0, itemIdx + 1),
                                    added,
                                    ...cur.slice(itemIdx + 1),
                                  ],
                                });
                              } else if (e.key === "Backspace" && item.text === "") {
                                e.preventDefault();
                                const cur = (block.items ?? []).filter((it) => it.id !== item.id);
                                if (cur.length === 0) deleteBlock(index);
                                else updateBlock(block.id, { items: cur });
                              }
                            }}
                            className={`flex-1 bg-transparent text-sm focus:outline-none ${
                              item.checked
                                ? "text-[var(--text-secondary)] line-through"
                                : "text-[var(--text-primary)]"
                            }`}
                          />
                        ) : (
                          <span
                            className={`text-sm ${
                              item.checked
                                ? "text-[var(--text-secondary)] line-through"
                                : "text-[var(--text-primary)]"
                            }`}
                          >
                            <InlineText
                              text={item.text}
                              allPages={allPages}
                              onSelectPageById={onSelectPageById}
                            />
                          </span>
                        )}
                      </div>
                    ))}
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() =>
                          updateBlock(block.id, {
                            items: [
                              ...(block.items ?? []),
                              { id: crypto.randomUUID(), text: "", checked: false },
                            ],
                          })
                        }
                        className="inline-flex items-center gap-1 pl-6 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      >
                        <Plus className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                        <span>Tambah item</span>
                      </button>
                    )}
                  </div>
                )}

                {block.type === "codeBlock" &&
                  (block.language?.toLowerCase() === "mermaid" ? (
                    <MermaidBlockView
                      block={block}
                      isAdmin={isAdmin}
                      onChange={(patch) => updateBlock(block.id, patch)}
                    />
                  ) : (
                    <CodeBlockView
                      block={block}
                      isAdmin={isAdmin}
                      onChange={(patch) => updateBlock(block.id, patch)}
                    />
                  ))}

                {block.type === "mikrotikWinbox" && (
                  <MikrotikBlockView
                    block={block}
                    isAdmin={isAdmin}
                    onChange={(patch) => updateBlock(block.id, patch)}
                  />
                )}

                {block.type === "multiPlatformConfig" && (
                  <MultiPlatformConfigBlockView
                    block={block}
                    isAdmin={isAdmin}
                    onChange={(patch) => updateBlock(block.id, patch)}
                  />
                )}

                {block.type === "ipTable" && (
                  <IpTableBlockView
                    block={block}
                    isAdmin={isAdmin}
                    allPages={allPages}
                    onSelectPageById={onSelectPageById}
                    onChange={(patch) => updateBlock(block.id, patch)}
                  />
                )}

                {block.type === "diffComparison" && (
                  <DiffComparisonBlockView
                    block={block}
                    isAdmin={isAdmin}
                    onChange={(patch) => updateBlock(block.id, patch)}
                  />
                )}

                {block.type === "diagnosticChecklist" && (
                  <DiagnosticChecklistBlockView
                    block={block}
                    isAdmin={isAdmin}
                    onChange={(patch) => updateBlock(block.id, patch)}
                  />
                )}

                {block.type === "video" && (
                  <VideoBlockView
                    block={block}
                    isAdmin={isAdmin}
                    onChange={(patch) => updateBlock(block.id, patch)}
                    onUploadVideo={() => openFilePicker("video", block.id)}
                  />
                )}

                {block.type === "asciiArt" && (
                  <AsciiSymbolBlockView
                    block={block}
                    isAdmin={isAdmin}
                    onChange={(patch) => updateBlock(block.id, patch)}
                  />
                )}

                {block.type === "labStep" && (
                  <LabStepBlockView
                    block={block}
                    stepNumber={labStepNumberById.get(block.id) ?? 1}
                    isAdmin={isAdmin}
                    allPages={allPages}
                    onSelectPageById={onSelectPageById}
                    onChange={(patch) => updateBlock(block.id, patch)}
                    onSelectText={(el) => handleTextareaSelect(block.id, el)}
                  />
                )}

                {block.type === "image" && (
                  <ImageBlockView
                    block={block}
                    isAdmin={isAdmin}
                    onChange={(patch) => updateBlock(block.id, patch)}
                    onAddPhotosFromDrive={(remainingSlots) => {
                      replaceImageItemRef.current = null;
                      insertAfterBlockIdRef.current = null;
                      appendImagesTargetRef.current = {
                        blockId: block.id,
                        maxAdd: remainingSlots,
                      };
                      openFilePicker("image", null);
                    }}
                    onReplacePhotoFromDrive={(itemId) => {
                      appendImagesTargetRef.current = null;
                      insertAfterBlockIdRef.current = null;
                      replaceImageItemRef.current = {
                        blockId: block.id,
                        itemId,
                      };
                      openFilePicker("image", block.id);
                    }}
                  />
                )}

                {block.type === "table" && (
                  <TableBlockView
                    block={block}
                    isAdmin={isAdmin}
                    allPages={allPages}
                    onSelectPageById={onSelectPageById}
                    onChange={(patch) => updateBlock(block.id, patch)}
                    onDeleteBlock={() => deleteBlock(index)}
                  />
                )}

                {block.type === "driveAttachment" && (
                  <DriveAttachmentBlockView
                    block={block}
                    isAdmin={isAdmin}
                    onReplace={() => openFilePicker("all", block.id)}
                    onChange={(patch) => updateBlock(block.id, patch)}
                  />
                )}

                {block.type === "bookmark" && (
                  <BookmarkBlockView
                    block={block}
                    isAdmin={isAdmin}
                    onChange={(patch) => updateBlock(block.id, patch)}
                  />
                )}

                {block.type === "divider" && (
                  <hr className="my-4 border-0 border-t border-[var(--border-subtle)]" />
                )}
              </div>
            );
          })}
        </div>
      )}

      <HeadingMinibar headings={headings} onJumpToHeading={handleJumpToHeading} />

      {isAdmin && mentionMenu.open && (
        <div
          role="listbox"
          aria-label="Tautkan halaman internal"
          className="fixed bottom-5 left-1/2 z-50 w-80 max-w-[calc(100vw-2rem)] -translate-x-1/2 overflow-hidden rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-1.5 shadow-xl"
        >
          <p className="border-b border-[var(--border-subtle)] px-2 pb-1 text-[11px] font-medium text-[var(--text-secondary)]">
            Tautkan Halaman (`[[{mentionMenu.query}`)
          </p>
          {mentionCandidates.length === 0 ? (
            <p className="px-2 py-3 text-center text-xs text-[var(--text-secondary)]">
              Tidak ada halaman yang cocok.
            </p>
          ) : (
            <ul className="mt-1 max-h-56 space-y-0.5 overflow-y-auto">
              {mentionCandidates.map((cand, idx) => (
                <li key={cand.id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={idx === mentionMenu.selectedIndex}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => insertWikiMention(cand)}
                    className={`flex w-full items-center gap-2 rounded-[6px] px-2 py-1.5 text-left text-xs transition-colors ${
                      idx === mentionMenu.selectedIndex
                        ? "bg-[var(--bg-active)] font-medium text-[var(--accent)]"
                        : "text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                    }`}
                  >
                    <PageIcon icon={cand.icon} className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{cand.title}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {isAdmin && selectionToolbar.open && (
        <div
          ref={toolbarRef}
          role="toolbar"
          aria-label="Pemformatan teks"
          style={{ top: selectionToolbar.top, left: selectionToolbar.left }}
          className="absolute z-40 flex max-w-[calc(100vw-2rem)] flex-wrap items-center gap-1 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-1 shadow-lg"
        >
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => applySelectionWrap("**", "**")}
            aria-label="Tebal"
            title="Tebal"
            className="flex h-8 w-8 items-center justify-center rounded-[5px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            <Bold className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => applySelectionWrap("*", "*")}
            aria-label="Miring"
            title="Miring"
            className="flex h-8 w-8 items-center justify-center rounded-[5px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            <Italic className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => applySelectionWrap("__", "__")}
            aria-label="Garis Bawah"
            title="Garis Bawah"
            className="flex h-8 w-8 items-center justify-center rounded-[5px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            <UnderlineIcon className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => applySelectionWrap("~~", "~~")}
            aria-label="Coret"
            title="Coret"
            className="flex h-8 w-8 items-center justify-center rounded-[5px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            <Strikethrough className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => applySelectionWrap("`", "`")}
            aria-label="Kode Sebaris"
            title="Kode Sebaris"
            className="flex h-8 w-8 items-center justify-center rounded-[5px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            <Code className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => applySelectionSuperscript()}
            aria-label="Pangkat (Superscript)"
            title="Pangkat / Superscript (Ctrl+.)"
            className="flex h-8 w-8 items-center justify-center rounded-[5px] text-xs font-semibold leading-none text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            <span>
              X<sup className="ml-[1px] text-[9px]">2</sup>
            </span>
          </button>

          <div className="relative">
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setSelectionToolbar((prev) => ({
                  ...prev,
                  colorMenuOpen: !prev.colorMenuOpen,
                  linkInputOpen: false,
                }));
              }}
              aria-label="Warna Teks"
              title="Warna Teks"
              className="flex h-8 w-8 flex-col items-center justify-center rounded-[5px] text-xs font-semibold leading-none text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              <span>A</span>
              <span className="mt-0.5 h-[2.5px] w-3.5 rounded-full bg-[#EB5757]" />
            </button>

            {selectionToolbar.colorMenuOpen && (
              <div
                role="menu"
                aria-label="Pilih warna teks"
                className="absolute left-0 top-9 z-50 flex max-w-[calc(100vw-2rem)] flex-wrap items-center gap-1 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-1.5 shadow-lg"
              >
                {NOTION_TEXT_COLORS.map((swatch) => (
                  <button
                    key={swatch.label}
                    type="button"
                    role="menuitem"
                    title={swatch.label}
                    aria-label={`Warna ${swatch.label}`}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => applySelectionColor(swatch.value)}
                    className="flex h-7 w-7 flex-col items-center justify-center rounded-[5px] border border-[var(--border-subtle)] text-xs font-semibold leading-none hover:bg-[var(--bg-hover)]"
                    style={{ color: swatch.value ?? "var(--text-primary)" }}
                  >
                    <span>A</span>
                    <span
                      className="mt-0.5 h-[2px] w-3 rounded-full"
                      style={{ backgroundColor: swatch.value ?? "var(--text-secondary)" }}
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setSelectionToolbar((prev) => ({
                ...prev,
                colorMenuOpen: false,
                linkInputOpen: !prev.linkInputOpen,
              }));
            }}
            aria-label="Tautan"
            title="Tautan"
            className="flex h-8 w-8 items-center justify-center rounded-[5px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            <Link2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          </button>

          {selectionToolbar.linkInputOpen && (
            <div className="flex items-center gap-1 border-l border-[var(--border-subtle)] pl-1.5">
              <input
                id="selection-toolbar-link-url"
                name="selection-toolbar-link-url"
                type="url"
                autoComplete="off"
                autoFocus
                value={selectionToolbar.linkUrl}
                onChange={(e) =>
                  setSelectionToolbar((prev) => ({ ...prev, linkUrl: e.target.value }))
                }
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    applySelectionLink();
                  }
                }}
                placeholder="https://contoh.com"
                aria-label="Alamat tautan"
                className="h-8 w-44 rounded-[4px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-2 text-xs text-[var(--text-primary)]"
              />
              <button
                type="button"
                onClick={applySelectionLink}
                className="h-8 rounded-[4px] bg-[var(--accent)] px-2.5 text-xs font-medium text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
              >
                Terapkan
              </button>
            </div>
          )}
        </div>
      )}

      {!isAdmin && guestSelection.open && (
        <div
          style={{ top: guestSelection.top, left: guestSelection.left }}
          className="absolute z-40"
        >
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              void onSaveHighlight(guestSelection.text)
                .then(() => {
                  setGuestSelection((prev) => ({ ...prev, savedFeedback: true }));
                  if (guestFeedbackTimerRef.current !== null) {
                    window.clearTimeout(guestFeedbackTimerRef.current);
                  }
                  guestFeedbackTimerRef.current = window.setTimeout(() => {
                    setGuestSelection((prev) => ({ ...prev, open: false }));
                    guestFeedbackTimerRef.current = null;
                  }, 900);
                })
                .catch(() => {
                  // Ignore local IndexedDB write failures.
                });
            }}
            className="flex min-h-[38px] items-center gap-2 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-xs font-medium text-[var(--text-primary)] shadow-lg hover:bg-[var(--bg-hover)]"
          >
            {guestSelection.savedFeedback ? (
              <>
                <Check className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
                <span>Kutipan Tersimpan</span>
              </>
            ) : (
              <>
                <Highlighter className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
                <span>Simpan Kutipan Lokal</span>
              </>
            )}
          </button>
        </div>
      )}

      {localHighlights.length > 0 && (
        <section
          aria-label="Kutipan dan stabilo lokal"
          className="mt-6 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
        >
          <h2 className="flex items-center gap-2 text-sm font-medium text-[var(--text-primary)]">
            <Highlighter className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
            <span>Kutipan Lokal ({localHighlights.length})</span>
          </h2>
          <ul className="mt-3 space-y-2">
            {localHighlights.map((item) => (
              <li
                key={item.id}
                className="flex items-start justify-between gap-3 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-primary)]"
              >
                <span className="leading-relaxed">&ldquo;{item.text}&rdquo;</span>
                <button
                  type="button"
                  onClick={() => void onDeleteHighlight(item.id)}
                  aria-label="Hapus kutipan lokal"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[4px] text-[var(--text-secondary)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger)]"
                >
                  <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <DriveFolderPickerModal
        open={pendingUploadFiles.length > 0}
        files={pendingUploadFiles}
        uploading={uploadingDrive}
        uploadProgress={uploadProgress}
        errorText={modalUploadError}
        onConfirmUpload={handleConfirmDriveUpload}
        onClose={() => {
          if (!uploadingDrive) {
            replaceBlockIdRef.current = null;
            videoUploadBlockIdRef.current = null;
            appendImagesTargetRef.current = null;
            replaceImageItemRef.current = null;
            insertAfterBlockIdRef.current = null;
            setPendingUploadFiles([]);
            setModalUploadError(null);
          }
        }}
      />
    </div>
  );
}
