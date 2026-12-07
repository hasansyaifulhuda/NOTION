"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ChevronDown,
  ChevronRight,
  Plus,
  Sparkles,
} from "lucide-react";
import {
  blocksToPlainText,
  getPageVisibility,
  normalizeBlockImages,
  parseBlocksFromPage,
  serializeBlocksToDoc,
} from "@/lib/blocks";
import { buildAllBlocksShowcase } from "@/lib/blockShowcase";
import {
  normalizeAndSanitizeUrl,
  sanitizeImageUrl,
  sanitizeSafeUrl,
} from "@/lib/sanitize";
import { isGDriveConfigured, uploadMediaViaOAuth } from "@/lib/storage/gdrive";
import { enqueueImageOutbox } from "@/lib/storage/offlineMediaQueue";
import type {
  AccessRole,
  EditorBlock,
  ImageBlockItem,
  LocalHighlight,
  TiptapDocument,
  WorkspacePage,
} from "@/types/workspace";
import type { BlockCatalogActionId } from "@/components/editor/BlockCatalog";
import {
  applyColorToTextRange,
  buildBlockFromCatalog,
  duplicateBlockWithFreshIds,
} from "@/components/editor/blockMutations";
import { BlockRow } from "@/components/editor/BlockRow";
import { DriveFolderPickerModal } from "@/components/editor/DriveFolderPickerModal";
import { HeadingMinibar, type TocHeading } from "@/components/editor/HeadingMinibar";
import { toggleSuperscriptSelection } from "@/components/editor/InlineText";
import {
  SelectionToolbar,
  type GuestSelectionState,
  type MentionMenuState,
  type SelectionToolbarState,
} from "@/components/editor/SelectionToolbar";
import type { SmartTablePreset } from "@/components/editor/SpecialBlocks";
import { computeSmartTablePatch } from "@/components/editor/SpecialBlocks";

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

const CLOSED_MENTION_MENU: MentionMenuState = {
  open: false,
  blockId: "",
  query: "",
  triggerStart: 0,
  cursorEnd: 0,
  selectedIndex: 0,
};
const EMPTY_MENTION_CANDIDATES: WorkspacePage[] = [];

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
  const [mentionMenu, setMentionMenu] = useState<MentionMenuState>({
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

  const [selectionToolbar, setSelectionToolbar] = useState<SelectionToolbarState>({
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

  const [guestSelection, setGuestSelection] = useState<GuestSelectionState>({
    open: false,
    text: "",
    top: 0,
    left: 0,
    savedFeedback: false,
  });

  const blocksRef = useRef(blocks);
  blocksRef.current = blocks;
  const editingBlockIdRef = useRef(editingBlockId);
  editingBlockIdRef.current = editingBlockId;
  const mentionMenuRef = useRef(mentionMenu);
  mentionMenuRef.current = mentionMenu;
  const onOpenAiPasteRef = useRef(onOpenAiPaste);
  onOpenAiPasteRef.current = onOpenAiPaste;
  const onNotifyRef = useRef(onNotify);
  onNotifyRef.current = onNotify;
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

  const applyUploadedImagesToBlocks = useCallback(
    (
      baseBlocks: EditorBlock[],
      uploadedImages: ImageBlockItem[],
      newBlockIds: string[],
      insertCursorStart: number
    ): EditorBlock[] => {
      if (uploadedImages.length === 0) return baseBlocks;
      const appendTarget = appendImagesTargetRef.current;
      const replaceImgItem = replaceImageItemRef.current;
      let nextBlocks = [...baseBlocks];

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
        let cursor = insertCursorStart;
        for (
          let chunkStart = 0, blockIdx = 0;
          chunkStart < uploadedImages.length;
          chunkStart += 4, blockIdx += 1
        ) {
          const chunk = uploadedImages.slice(chunkStart, chunkStart + 4);
          const newImgBlock: EditorBlock = {
            id: newBlockIds[blockIdx] ?? crypto.randomUUID(),
            type: "image",
            ...(chunk[0]?.fileId ? { fileId: chunk[0].fileId } : {}),
            src: chunk[0]!.src,
            alt: chunk[0]!.alt,
            width: "100%",
            align: "center",
            gridMode: "auto",
            verticalAlign: "top",
            images: chunk,
          };
          if (cursor >= 0) {
            cursor += 1;
            nextBlocks.splice(cursor, 0, newImgBlock);
          } else {
            nextBlocks.push(newImgBlock);
          }
        }
      }

      return nextBlocks;
    },
    []
  );

  const enqueueOfflineImages = useCallback(
    async (imageFiles: File[], customNames?: string[], folderId?: string) => {
      const insertAfterId = insertAfterBlockIdRef.current;
      const baseBlocks = blocksRef.current;
      const insertCursor = insertAfterId
        ? baseBlocks.findIndex((b) => b.id === insertAfterId)
        : -1;
      const isPublicAsset =
        page.is_published && getPageVisibility(page) === "public";
      const existingTargetBlockId =
        replaceImageItemRef.current?.blockId ??
        appendImagesTargetRef.current?.blockId ??
        null;
      const chunkCount = Math.max(1, Math.ceil(imageFiles.length / 4));
      const newBlockIds = Array.from({ length: chunkCount }, () =>
        crypto.randomUUID()
      );
      const queuedImages: ImageBlockItem[] = [];

      for (let i = 0; i < imageFiles.length; i += 1) {
        const file = imageFiles[i]!;
        const targetBlockId =
          existingTargetBlockId ??
          newBlockIds[Math.floor(i / 4)] ??
          newBlockIds[0]!;
        const { entry, localSrc } = await enqueueImageOutbox({
          pageId: page.id,
          blockId: targetBlockId,
          file,
          fileName: customNames?.[i] || file.name,
          folderId,
          makePublic: isPublicAsset,
        });
        queuedImages.push({
          id: crypto.randomUUID(),
          src: localSrc,
          alt: entry.fileName,
          caption: "",
          width: "100%",
        });
      }

      const nextBlocks = applyUploadedImagesToBlocks(
        baseBlocks,
        queuedImages,
        newBlockIds,
        insertCursor
      );
      commitBlocks(nextBlocks);
      replaceBlockIdRef.current = null;
      videoUploadBlockIdRef.current = null;
      appendImagesTargetRef.current = null;
      replaceImageItemRef.current = null;
      insertAfterBlockIdRef.current = null;
      onNotify?.(
        queuedImages.length === 1
          ? "Foto disimpan ke antrean offline. Otomatis terunggah saat online."
          : `${queuedImages.length} foto disimpan ke antrean offline. Otomatis terunggah saat online.`
      );
    },
    [page, applyUploadedImagesToBlocks, commitBlocks, onNotify]
  );

  const queueFilesForDrive = useCallback(
    (files: File[]) => {
      if (!isAdmin || files.length === 0) return;
      const isOfflineNow =
        typeof navigator !== "undefined" && !navigator.onLine;
      const allImages = files.every((f) => f.type.startsWith("image/"));
      if ((isOfflineNow || !isGDriveConfigured()) && allImages) {
        setUploadError(null);
        void enqueueOfflineImages(files);
        return;
      }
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
    },
    [isAdmin, enqueueOfflineImages]
  );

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
      if (blockType === "driveAttachment" && isGDriveConfigured()) {
        appendImagesTargetRef.current = null;
        replaceImageItemRef.current = null;
        insertAfterBlockIdRef.current = afterBlockId;
        openFilePicker("all", null);
        return;
      }

      const newBlock = buildBlockFromCatalog(blockType);
      const current = blocksRef.current;
      const targetIdx = afterBlockId
        ? current.findIndex((b) => b.id === afterBlockId)
        : -1;
      const next =
        targetIdx >= 0
          ? [
              ...current.slice(0, targetIdx + 1),
              newBlock,
              ...current.slice(targetIdx + 1),
            ]
          : [...current, newBlock];

      commitBlocks(next);
      setEditingBlockId(newBlock.id);
    },
    [isAdmin, commitBlocks, openFilePicker]
  );

  useEffect(() => {
    if (!isAdmin) return;

    function onAddBlock(event: Event) {
      const blockType = (
        event as CustomEvent<{ blockType?: BlockCatalogActionId }>
      ).detail?.blockType;
      if (blockType) insertBlockFromCatalog(blockType, null);
    }

    function onInsertShowcase() {
      const showcase = buildAllBlocksShowcase();
      const current = blocksRef.current;
      const isEmptyPara =
        current.length === 1 &&
        current[0]?.type === "paragraph" &&
        !(current[0]?.text ?? "").trim();
      commitBlocks(isEmptyPara ? showcase : [...current, ...showcase]);
      setEditingBlockId(null);
      onNotify?.("Template uji semua blok berhasil disisipkan.");
    }

    function onClearAllBlocks() {
      commitBlocks([]);
      setEditingBlockId(null);
      onNotify?.("Seluruh blok di halaman ini telah dikosongkan.");
    }

    function onInsertCustomBlock(event: Event) {
      const customBlock = (event as CustomEvent<{ block?: EditorBlock }>).detail
        ?.block;
      if (!customBlock) return;
      const current = blocksRef.current;
      const isEmptyPara =
        current.length === 1 &&
        current[0]?.type === "paragraph" &&
        !(current[0]?.text ?? "").trim();
      commitBlocks(isEmptyPara ? [customBlock] : [...current, customBlock], true);
      setEditingBlockId(null);
      onNotify?.("Hasil perhitungan berhasil disisipkan ke halaman aktif.");
    }

    function onInsertAiBlocks(event: Event) {
      const detail = (
        event as CustomEvent<{
          blocks?: EditorBlock[];
          afterBlockId?: string | null;
        }>
      ).detail;
      const incoming = detail?.blocks;
      if (!incoming || incoming.length === 0) return;

      const current = blocksRef.current;
      const afterIdx = detail?.afterBlockId
        ? current.findIndex((b) => b.id === detail.afterBlockId)
        : -1;
      const isEmptyPara =
        current.length === 1 &&
        current[0]?.type === "paragraph" &&
        !(current[0]?.text ?? "").trim();

      const next =
        afterIdx >= 0
          ? [
              ...current.slice(0, afterIdx + 1),
              ...incoming,
              ...current.slice(afterIdx + 1),
            ]
          : isEmptyPara
            ? incoming
            : [...current, ...incoming];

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
        left: Math.max(
          0,
          Math.min(rect.left - cRect.left, Math.max(0, cRect.width - 240))
        ),
        savedFeedback: false,
      });
    }
    document.addEventListener("mouseup", handleMouseUp);
    return () => document.removeEventListener("mouseup", handleMouseUp);
  }, [isAdmin]);

  useEffect(() => {
    function onMediaSynced(event: Event) {
      const detail = (
        event as CustomEvent<{
          pageId?: string;
          replacements?: Array<{ localSrc: string; fileId: string; src: string }>;
        }>
      ).detail;
      if (!detail || detail.pageId !== page.id || !detail.replacements?.length) {
        return;
      }
      const repMap = new Map(detail.replacements.map((r) => [r.localSrc, r]));
      setBlocks((prev) =>
        prev.map((b) => {
          if (b.type !== "image") return b;
          const nextImages = b.images?.map((it) => {
            const match = repMap.get(it.src);
            return match ? { ...it, fileId: match.fileId, src: match.src } : it;
          });
          const primaryMatch = b.src ? repMap.get(b.src) : undefined;
          const imagesChanged = nextImages?.some(
            (it, idx) => it !== b.images?.[idx]
          );
          if (!primaryMatch && !imagesChanged) return b;
          return {
            ...b,
            ...(primaryMatch
              ? { fileId: primaryMatch.fileId, src: primaryMatch.src }
              : {}),
            ...(nextImages ? { images: nextImages } : {}),
          };
        })
      );
    }

    window.addEventListener("cloudnote:media-synced", onMediaSynced);
    return () => window.removeEventListener("cloudnote:media-synced", onMediaSynced);
  }, [page.id]);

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

        const existingTargetBlockId =
          replaceImgItem?.blockId ?? appendTarget?.blockId ?? null;
        const chunkCount = Math.max(1, Math.ceil(pendingUploadFiles.length / 4));
        const newBlockIds = Array.from({ length: chunkCount }, () =>
          crypto.randomUUID()
        );
        const uploadedImages: ImageBlockItem[] = [];
        let queuedCount = 0;

        for (let i = 0; i < pendingUploadFiles.length; i++) {
          const file = pendingUploadFiles[i]!;
          const customName = renamedFileNames[i] || file.name;
          const isPublicAsset =
            page.is_published && getPageVisibility(page) === "public";
          setUploadProgress(`Mengunggah ${i + 1}/${pendingUploadFiles.length}...`);

          let uploaded: Awaited<ReturnType<typeof uploadMediaViaOAuth>> | null =
            null;
          if (typeof navigator === "undefined" || navigator.onLine) {
            try {
              uploaded = await uploadMediaViaOAuth(file, folderId, customName, {
                makePublic: isPublicAsset,
              });
            } catch (uploadErr) {
              if (!file.type.startsWith("image/")) {
                throw uploadErr;
              }
            }
          }

          if (!uploaded && file.type.startsWith("image/")) {
            const targetBlockId =
              existingTargetBlockId ??
              newBlockIds[Math.floor(i / 4)] ??
              newBlockIds[0]!;
            const { entry, localSrc } = await enqueueImageOutbox({
              pageId: page.id,
              blockId: targetBlockId,
              file,
              fileName: customName,
              folderId,
              makePublic: isPublicAsset,
            });
            uploadedImages.push({
              id: crypto.randomUUID(),
              src: localSrc,
              alt: entry.fileName,
              caption: "",
              width: "100%",
            });
            queuedCount += 1;
            continue;
          }

          if (!uploaded) {
            throw new Error("Upload lampiran membutuhkan koneksi internet aktif.");
          }

          if (videoTargetId && i === 0) {
            const driveVideoUrl =
              uploaded.webViewLink ??
              `https://drive.google.com/file/d/${uploaded.id}/view`;
            nextBlocks = nextBlocks.map((b) =>
              b.id === videoTargetId
                ? {
                    ...b,
                    fileId: uploaded.id,
                    url: driveVideoUrl,
                    caption: b.caption || uploaded.name,
                  }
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
            const safeUrl = sanitizeSafeUrl(
              uploaded.webViewLink ?? uploaded.previewUrl
            );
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
              nextBlocks = nextBlocks.map((b) =>
                b.id === replaceId ? attachmentBlock : b
              );
            } else if (insertCursor >= 0) {
              insertCursor += 1;
              nextBlocks.splice(insertCursor, 0, attachmentBlock);
            } else {
              nextBlocks.push(attachmentBlock);
            }
          }
        }

        if (uploadedImages.length > 0) {
          nextBlocks = applyUploadedImagesToBlocks(
            nextBlocks,
            uploadedImages,
            newBlockIds,
            insertCursor
          );
        }

        commitBlocks(nextBlocks);
        const count = pendingUploadFiles.length;
        replaceBlockIdRef.current = null;
        videoUploadBlockIdRef.current = null;
        appendImagesTargetRef.current = null;
        replaceImageItemRef.current = null;
        insertAfterBlockIdRef.current = null;
        setPendingUploadFiles([]);
        if (queuedCount > 0) {
          onNotify?.(
            queuedCount === count
              ? `${queuedCount} foto disimpan ke antrean offline. Otomatis terunggah saat online.`
              : `${count - queuedCount} file terunggah ke Drive, ${queuedCount} foto masuk antrean offline.`
          );
        } else {
          onNotify?.(
            count === 1
              ? "1 file berhasil diunggah ke Google Drive."
              : `${count} file berhasil diunggah ke Google Drive.`
          );
        }
      } catch (error) {
        setModalUploadError(
          error instanceof Error
            ? error.message
            : "Gagal mengunggah file ke Google Drive."
        );
      } finally {
        setUploadingDrive(false);
        setUploadProgress(null);
      }
    },
    [
      isAdmin,
      page,
      pendingUploadFiles,
      applyUploadedImagesToBlocks,
      commitBlocks,
      onNotify,
    ]
  );

  const updateBlock = useCallback(
    (blockId: string, patch: Partial<EditorBlock>, immediate = false) => {
      commitBlocks(
        blocksRef.current.map((b) => (b.id === blockId ? { ...b, ...patch } : b)),
        immediate
      );
    },
    [commitBlocks]
  );

  const setToggleOpenState = useCallback(
    (blockId: string, nextOpen: boolean) => {
      const next = blocksRef.current.map((b) =>
        b.id === blockId ? { ...b, open: nextOpen } : b
      );
      if (isAdmin) {
        commitBlocks(next);
      } else {
        setBlocks(next);
      }
    },
    [isAdmin, commitBlocks]
  );

  function setAllTogglesOpen(nextOpen: boolean) {
    const next = blocksRef.current.map((b) =>
      b.type === "toggle" ? { ...b, open: nextOpen } : b
    );
    if (isAdmin) {
      commitBlocks(next);
    } else {
      setBlocks(next);
    }
  }

  const applySmartTableLayout = useCallback(
    (block: EditorBlock, preset: SmartTablePreset) => {
      updateBlock(block.id, computeSmartTablePatch(block, preset));
      setAutoLayoutBlockId(null);
      const label =
        preset === "autoFit"
          ? "Tabel dirapikan otomatis sesuai panjang konten."
          : preset === "equal"
            ? "Lebar semua kolom dibagi sama rata (100%)."
            : "Tabel diubah ke Mode Padat / Kompak.";
      onNotifyRef.current?.(label);
    },
    [updateBlock]
  );

  const reorderBlockByIds = useCallback(
    (dragId: string, dropId: string) => {
      if (dragId === dropId) return;
      const current = blocksRef.current;
      const fromIdx = current.findIndex((b) => b.id === dragId);
      const toIdx = current.findIndex((b) => b.id === dropId);
      if (fromIdx === -1 || toIdx === -1) return;
      const next = [...current];
      const [moved] = next.splice(fromIdx, 1);
      if (!moved) return;
      next.splice(toIdx, 0, moved);
      commitBlocks(next);
    },
    [commitBlocks]
  );

  const moveBlock = useCallback(
    (index: number, direction: "up" | "down") => {
      const current = blocksRef.current;
      const targetIdx = direction === "up" ? index - 1 : index + 1;
      if (targetIdx < 0 || targetIdx >= current.length) return;
      const next = [...current];
      const [moved] = next.splice(index, 1);
      if (!moved) return;
      next.splice(targetIdx, 0, moved);
      commitBlocks(next);
    },
    [commitBlocks]
  );

  const duplicateBlock = useCallback(
    (index: number) => {
      const current = blocksRef.current;
      const source = current[index];
      if (!source) return;
      const copy = duplicateBlockWithFreshIds(source);
      commitBlocks([...current.slice(0, index + 1), copy, ...current.slice(index + 1)]);
    },
    [commitBlocks]
  );

  const deleteBlock = useCallback(
    (index: number) => {
      const current = blocksRef.current;
      const removed = current[index];
      const next = current.filter((_, i) => i !== index);
      commitBlocks(next);
      if (removed && editingBlockIdRef.current === removed.id) {
        setEditingBlockId(next[Math.max(0, index - 1)]?.id ?? null);
      }
      setSelectionToolbar((prev) =>
        prev.open
          ? { ...prev, open: false, colorMenuOpen: false, linkInputOpen: false }
          : prev
      );
    },
    [commitBlocks]
  );

  const handleTextareaSelect = useCallback(
    (blockId: string, el: HTMLTextAreaElement) => {
      const caret = el.selectionStart;
      if (caret !== el.selectionEnd) {
        setMentionMenu((prev) => (prev.open ? { ...prev, open: false } : prev));
      } else {
        const match = /\[\[([^[\]\n]*)$/.exec(el.value.slice(0, caret));
        if (match) {
          setMentionMenu({
            open: true,
            blockId,
            query: match[1] ?? "",
            triggerStart: match.index,
            cursorEnd: caret,
            selectedIndex: 0,
          });
        } else {
          setMentionMenu((prev) => (prev.open ? { ...prev, open: false } : prev));
        }
      }

      const start = el.selectionStart;
      const end = el.selectionEnd;
      if (start === end || !containerRef.current) {
        setSelectionToolbar((prev) =>
          prev.open
            ? { ...prev, open: false, colorMenuOpen: false, linkInputOpen: false }
            : prev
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
        left: Math.max(
          0,
          Math.min(elRect.left - cRect.left, Math.max(0, cRect.width - 300))
        ),
        colorMenuOpen: false,
        linkInputOpen: false,
        linkUrl: "",
      });
    },
    []
  );

  const insertWikiMention = useCallback(
    (targetPage: WorkspacePage) => {
      const menu = mentionMenuRef.current;
      const targetBlock = blocksRef.current.find((b) => b.id === menu.blockId);
      if (!targetBlock) return;
      const text = targetBlock.text ?? "";
      const mentionMarkup = `[[${targetPage.id}|${targetPage.title}]]`;
      const updated = `${text.slice(0, menu.triggerStart)}${mentionMarkup}${text.slice(menu.cursorEnd)}`;
      updateBlock(targetBlock.id, { text: updated });
      setMentionMenu((prev) => ({ ...prev, open: false, query: "" }));
    },
    [updateBlock]
  );

  const handleDragOverBlock = useCallback((blockId: string) => {
    setDragOverBlockId((prev) => (prev === blockId ? prev : blockId));
  }, []);

  const handleDragLeaveBlock = useCallback((blockId: string) => {
    setDragOverBlockId((prev) => (prev === blockId ? null : prev));
  }, []);

  const handleDropBlock = useCallback(
    (dragId: string, dropId: string) => {
      setDragOverBlockId(null);
      reorderBlockByIds(dragId, dropId);
    },
    [reorderBlockByIds]
  );

  const handleDragEndBlock = useCallback(() => {
    setDragOverBlockId(null);
  }, []);

  const handleToggleInsertMenu = useCallback((blockId: string) => {
    setAutoLayoutBlockId(null);
    setInsertMenuBlockId((prev) => (prev === blockId ? null : blockId));
  }, []);

  const handleCloseInsertMenu = useCallback(() => {
    setInsertMenuBlockId(null);
  }, []);

  const handleToggleAutoLayout = useCallback((blockId: string) => {
    setInsertMenuBlockId(null);
    setAutoLayoutBlockId((prev) => (prev === blockId ? null : blockId));
  }, []);

  const handleCloseAutoLayout = useCallback(() => {
    setAutoLayoutBlockId(null);
  }, []);

  const handleFlushPending = useCallback(() => {
    if (pendingCommitBlocksRef.current) {
      flushCommitToParent(pendingCommitBlocksRef.current);
    }
  }, [flushCommitToParent]);

  const handleCloseSelectionToolbar = useCallback(() => {
    setSelectionToolbar((prev) =>
      prev.open
        ? { ...prev, open: false, colorMenuOpen: false, linkInputOpen: false }
        : prev
    );
  }, []);

  const handleAddPhotosFromDrive = useCallback(
    (blockId: string, remainingSlots: number) => {
      replaceImageItemRef.current = null;
      insertAfterBlockIdRef.current = null;
      appendImagesTargetRef.current = { blockId, maxAdd: remainingSlots };
      openFilePicker("image", null);
    },
    [openFilePicker]
  );

  const handleReplacePhotoFromDrive = useCallback(
    (blockId: string, itemId: string) => {
      appendImagesTargetRef.current = null;
      insertAfterBlockIdRef.current = null;
      replaceImageItemRef.current = { blockId, itemId };
      openFilePicker("image", blockId);
    },
    [openFilePicker]
  );

  const handleOpenAiPasteForBlock = useCallback((afterBlockId: string) => {
    onOpenAiPasteRef.current?.(afterBlockId);
  }, []);

  function applySelectionWrap(prefix: string, suffix: string) {
    const target = blocks.find((b) => b.id === selectionToolbar.blockId);
    if (!target) return;
    const text = target.text ?? "";
    const { start, end } = selectionToolbar;
    const selected = text.slice(start, end);
    if (!selected) return;
    updateBlock(target.id, {
      text: `${text.slice(0, start)}${prefix}${selected}${suffix}${text.slice(end)}`,
    });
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
    const updated = applyColorToTextRange(
      target.text ?? "",
      selectionToolbar.start,
      selectionToolbar.end,
      hex
    );
    if (updated === null) return;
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
    const { start, end } = selectionToolbar;
    if (start === end) return;
    const result = toggleSuperscriptSelection(target.text ?? "", start, end);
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

  const toggleBlocks = blocks.filter((b) => b.type === "toggle");
  const allTogglesOpen =
    toggleBlocks.length > 0 && toggleBlocks.every((b) => b.open ?? true);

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
          {toggleBlocks.length > 1 && (
            <div className="print-hidden flex items-center justify-end">
              <button
                type="button"
                onClick={() => setAllTogglesOpen(!allTogglesOpen)}
                aria-label={
                  allTogglesOpen
                    ? "Tutup semua blok toggle di halaman ini"
                    : "Buka semua blok toggle di halaman ini"
                }
                className="inline-flex min-h-[32px] items-center gap-1.5 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent)]/50 hover:bg-[var(--bg-hover)]"
              >
                {allTogglesOpen ? (
                  <ChevronRight className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
                )}
                <span>
                  {allTogglesOpen
                    ? `Tutup Semua Toggle (${toggleBlocks.length})`
                    : `Buka Semua Toggle (${toggleBlocks.length})`}
                </span>
              </button>
            </div>
          )}

          {blocks.map((block, index) => {
            const isEditing = isAdmin && editingBlockId === block.id;
            const rowMentionActive =
              mentionMenu.open && mentionMenu.blockId === block.id;

            return (
              <BlockRow
                key={block.id}
                block={block}
                index={index}
                totalBlocks={blocks.length}
                blocks={blocks}
                allPages={allPages}
                isAdmin={isAdmin}
                isEditing={isEditing}
                isDragOver={dragOverBlockId === block.id}
                labStepNumber={labStepNumberById.get(block.id)}
                insertMenuOpen={insertMenuBlockId === block.id}
                autoLayoutOpen={autoLayoutBlockId === block.id}
                hasAiPaste={Boolean(onOpenAiPaste)}
                menuRef={insertMenuRef}
                toolbarRef={toolbarRef}
                mentionMenu={rowMentionActive ? mentionMenu : CLOSED_MENTION_MENU}
                mentionCandidates={
                  rowMentionActive ? mentionCandidates : EMPTY_MENTION_CANDIDATES
                }
                onDragOverBlock={handleDragOverBlock}
                onDragLeaveBlock={handleDragLeaveBlock}
                onDropBlock={handleDropBlock}
                onDragEndBlock={handleDragEndBlock}
                onToggleInsertMenu={handleToggleInsertMenu}
                onCloseInsertMenu={handleCloseInsertMenu}
                onToggleAutoLayout={handleToggleAutoLayout}
                onCloseAutoLayout={handleCloseAutoLayout}
                onApplySmartTableLayout={applySmartTableLayout}
                onMoveBlock={moveBlock}
                onDuplicateBlock={duplicateBlock}
                onDeleteBlock={deleteBlock}
                onInsertBlockFromCatalog={insertBlockFromCatalog}
                onOpenAiPasteForBlock={handleOpenAiPasteForBlock}
                onSetEditingBlockId={setEditingBlockId}
                onUpdateBlock={updateBlock}
                onCommitBlocks={commitBlocks}
                onFlushPending={handleFlushPending}
                onSetToggleOpenState={setToggleOpenState}
                onSelectPageById={onSelectPageById}
                onTextareaSelect={handleTextareaSelect}
                onCloseSelectionToolbar={handleCloseSelectionToolbar}
                onSetMentionMenu={setMentionMenu}
                onInsertWikiMention={insertWikiMention}
                onOpenFilePicker={openFilePicker}
                onAddPhotosFromDrive={handleAddPhotosFromDrive}
                onReplacePhotoFromDrive={handleReplacePhotoFromDrive}
              />
            );
          })}
        </div>
      )}

      <HeadingMinibar headings={headings} onJumpToHeading={handleJumpToHeading} />

      <SelectionToolbar
        isAdmin={isAdmin}
        toolbarRef={toolbarRef}
        selectionToolbar={selectionToolbar}
        setSelectionToolbar={setSelectionToolbar}
        mentionMenu={mentionMenu}
        mentionCandidates={mentionCandidates}
        guestSelection={guestSelection}
        localHighlights={localHighlights}
        onInsertWikiMention={insertWikiMention}
        onApplyWrap={applySelectionWrap}
        onApplyColor={applySelectionColor}
        onApplySuperscript={applySelectionSuperscript}
        onApplyLink={applySelectionLink}
        onSaveGuestHighlight={(text) => {
          void onSaveHighlight(text)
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
        onDeleteHighlight={onDeleteHighlight}
      />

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
