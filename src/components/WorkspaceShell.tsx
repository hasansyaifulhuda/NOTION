"use client";

import dynamic from "next/dynamic";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AlertCircle,
  ArrowUp,
  FolderPlus,
  ListPlus,
  Lock,
  Plus,
  Sparkles,
} from "lucide-react";
import {
  getCurrentAuthState,
  GUEST_STATE,
  signOutAdmin,
  type AuthState,
} from "@/lib/auth";
import type { ParsedBatchResult } from "@/lib/aiBatchParser";
import {
  createDefaultPageMark,
  getAllDevicePreferences,
  getAllPageMarks,
  getCachedPages,
  getDevicePreference,
  mergeRemotePageSummaries,
  removeCachedPage,
  replaceCachedPages,
  replacePageMarksAndPreferences,
  resetAllDeviceMarks,
  savePageVersionSnapshot,
  setDevicePreference,
  upsertCachedPage,
  upsertCachedPages,
  upsertPageMark,
} from "@/lib/storage/dexie";
import {
  buildSlug,
  checkRemotePinPageAccess,
  clearRemotePinUnlockSession,
  createRemotePage,
  deleteRemotePagePermanently,
  fetchRemotePageSummaries,
  isSupabaseConfigured,
  setRemotePagesVisibility,
  updateRemotePage,
  updateRemotePagesPublishState,
  upsertRemotePage,
  verifyRemotePinUnlock,
  type PinLookupResult,
} from "@/lib/storage/supabase";
import type {
  AccessRole,
  FolderContentSection,
  PageFont,
  PageFontSize,
  PageMark,
  PageVersionSnapshot,
  PageVisibilityMode,
  ThemeMode,
  TiptapDocument,
  WorkspacePage,
} from "@/types/workspace";
import {
  blocksToMarkdown,
  blocksToMikrotikRsc,
  blocksToPlainText,
  cloneBlocksWithFreshIds,
  collectDescendantIds,
  collectSubtreeIds,
  getAncestorChain,
  getFolderContentSections,
  getItemGroupSectionId,
  getPageDepth,
  getPageVisibility,
  isFolderPage,
  isPageAccessibleToRole,
  isSectionPage,
  mergePageDocMeta,
  parseAiMarkdownToBlocks,
  parseBlocksFromPage,
  serializeBlocksToDoc,
} from "@/lib/blocks";
import {
  buildExportFilename,
  buildJsonBackup,
  downloadTextFile,
  parseBackupSnapshotFull,
} from "@/lib/storage/gdrive";
import {
  loadOfflinePagesSnapshot,
  saveOfflinePagesSnapshot,
} from "@/lib/storage/offlineCache";
import { syncUrlQuery, useCloudSync } from "@/hooks/useCloudSync";
import { AddBlockMenuButton } from "@/components/editor/AddBlockMenuButton";
import { MobileTocButton, type TocHeading } from "@/components/editor/HeadingMinibar";
import {
  FolderMaterialsList,
  SiblingPageNav,
} from "@/components/FolderMaterialsList";
import {
  HomeDirectoryView,
  type HomeTab,
} from "@/components/HomeDirectoryView";
import { PageIcon } from "@/components/PageIcon";
import { PageProperties } from "@/components/PageProperties";
import { PinUnlockGate } from "@/components/PinUnlockGate";
import { VisibilitySelector } from "@/components/VisibilitySelector";
import { WorkspaceHeader } from "@/components/WorkspaceHeader";
import {
  ChunkErrorBoundary,
  WorkspaceModals,
  type MaterialModalState,
  type SectionModalState,
} from "@/components/WorkspaceModals";

const BlockEditor = dynamic(
  () => import("@/components/editor/BlockEditor").then((m) => m.BlockEditor),
  {
    ssr: false,
    loading: () => (
      <div className="space-y-3 py-4" aria-live="polite" aria-label="Memuat editor">
        <div className="shanz-skeleton h-6 w-2/3 rounded-[6px]" />
        <div className="shanz-skeleton h-4 w-full rounded-[6px]" />
        <div className="shanz-skeleton h-4 w-5/6 rounded-[6px]" />
        <div className="shanz-skeleton h-20 w-full rounded-[8px]" />
      </div>
    ),
  }
);

export function WorkspaceShell() {
  const [auth, setAuth] = useState<AuthState>(GUEST_STATE);
  const [theme, setTheme] = useState<ThemeMode>("dark");
  const [homeTab, setHomeTab] = useState<HomeTab>("public");

  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [iconPickerPage, setIconPickerPage] = useState<WorkspacePage | null>(null);
  const [materialModal, setMaterialModal] = useState<MaterialModalState>(null);
  const [sectionModal, setSectionModal] = useState<SectionModalState>(null);
  const [trashModalOpen, setTrashModalOpen] = useState(false);
  const [storageUsageModalOpen, setStorageUsageModalOpen] = useState(false);
  const [versionHistoryOpen, setVersionHistoryOpen] = useState(false);
  const [toolsModalOpen, setToolsModalOpen] = useState(false);
  const [isShareReadOnly, setIsShareReadOnly] = useState(false);
  const [pinUnlockedIds, setPinUnlockedIds] = useState<Set<string>>(() => new Set());
  const pinUnlockedIdsRef = useRef<Set<string>>(pinUnlockedIds);
  pinUnlockedIdsRef.current = pinUnlockedIds;
  const [pinGate, setPinGate] = useState<{
    slug: string;
    targetPageId?: string;
    lockedRoot: NonNullable<PinLookupResult["lockedRoot"]>;
  } | null>(null);
  const [sidePeekPage, setSidePeekPage] = useState<WorkspacePage | null>(null);
  const [transferProgress, setTransferProgress] = useState<{
    mode: "export" | "import";
    current: number;
    total: number;
    label: string;
  } | null>(null);
  const [aiNotesModal, setAiNotesModal] = useState<{
    open: boolean;
    afterBlockId: string | null;
  }>({ open: false, afterBlockId: null });
  const [folderBatchModalOpen, setFolderBatchModalOpen] = useState(false);

  const [pages, setPages] = useState<WorkspacePage[]>([]);
  const [activePageId, setActivePageId] = useState<string | null>(null);
  const [navHistory, setNavHistory] = useState<{
    stack: Array<string | null>;
    index: number;
  }>({ stack: [null], index: 0 });
  const [pageMarks, setPageMarks] = useState<Record<string, PageMark>>({});

  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [editorRevision, setEditorRevision] = useState(0);
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [showScrollTop, setShowScrollTop] = useState(false);

  const contextJsonInputRef = useRef<HTMLInputElement>(null);
  const inFlightTransferRef = useRef(false);
  const readingBarRef = useRef<HTMLDivElement>(null);
  const inFlightPublishIdsRef = useRef<Set<string>>(new Set());
  const pagesRef = useRef<WorkspacePage[]>([]);
  pagesRef.current = pages;
  const authRoleRef = useRef<AccessRole>(auth.role);
  authRoleRef.current = auth.role;
  const titleInputRef = useRef<HTMLInputElement>(null);
  const focusTitleOnIdRef = useRef<string | null>(null);

  const supabaseReady = isSupabaseConfigured();

  const handleMissingSlug = useCallback(async (slug: string) => {
    if (!supabaseReady || authRoleRef.current === "admin") {
      syncUrlQuery(null);
      return;
    }
    try {
      const lookup = await checkRemotePinPageAccess({ slug });
      if (!lookup.exists) {
        if (lookup.error) {
          setErrorMessage(lookup.error);
        }
        setPinGate(null);
        syncUrlQuery(null);
        return;
      }
      if (lookup.unlocked && lookup.pages && lookup.pages.length > 0) {
        const unlockedSet = new Set(pinUnlockedIdsRef.current);
        for (const p of lookup.pages) unlockedSet.add(p.id);
        pinUnlockedIdsRef.current = unlockedSet;
        setPinUnlockedIds(unlockedSet);
        try {
          window.sessionStorage.setItem(
            "cloudnote_pin_session",
            JSON.stringify(Array.from(unlockedSet))
          );
        } catch {
          // Ignore sessionStorage restrictions.
        }
        setPages((prev) => {
          const map = new Map(prev.map((item) => [item.id, item]));
          for (const p of lookup.pages!) map.set(p.id, p);
          return Array.from(map.values());
        });
        setPinGate(null);
        const targetId = lookup.targetPageId ?? lookup.pages[0]!.id;
        setActivePageId(targetId);
        setNavHistory({ stack: [targetId], index: 0 });
        return;
      }
      if (lookup.lockedRoot) {
        setPinGate({
          slug,
          targetPageId: lookup.targetPageId,
          lockedRoot: lookup.lockedRoot,
        });
      }
    } catch {
      syncUrlQuery(null);
    }
  }, [supabaseReady]);

  const {
    status,
    setStatus,
    setSaveState,
    saveState,
    isOffline,
    syncing,
    loadingContentPageId,
    failedContentPageId,
    ensurePageContentLoaded,
    syncFromSupabase,
    scheduleCloudSync,
    flushPendingCloudSync,
    retryFailedCloudSaves,
  } = useCloudSync({
    pagesRef,
    authRoleRef,
    setPages,
    setActivePageId,
    setNavHistory,
    setSidePeekPage,
    setSyncMessage,
    setErrorMessage,
    onMissingSlug: handleMissingSlug,
    onAuthExpired: (nextAuth) => {
      setAuth(nextAuth);
      setHomeTab("public");
      setSyncMessage("Sesi Admin berakhir. Kembali ke Mode Baca.");
    },
  });

  const applyTheme = useCallback((nextTheme: ThemeMode) => {
    setTheme(nextTheme);
    document.documentElement.setAttribute("data-theme", nextTheme);
    document.documentElement.classList.toggle("dark", nextTheme === "dark");
    try {
      window.localStorage.setItem("cloudnote_theme", nextTheme);
    } catch {
      // Ignore storage restrictions in private browsing mode.
    }
  }, []);

  const navigateToTarget = useCallback(
    (
      targetId: string | null,
      pagesList?: WorkspacePage[],
      historyMode: "push" | "skip" = "push"
    ) => {
      const source = pagesList ?? pagesRef.current;
      const sourceById = new Map(source.map((item) => [item.id, item]));
      const rawTarget = targetId ? sourceById.get(targetId) ?? null : null;
      const allowedTarget =
        rawTarget &&
        (isPageAccessibleToRole(rawTarget, sourceById, authRoleRef.current) ||
          (pinUnlockedIdsRef.current.has(rawTarget.id) &&
            !rawTarget.deleted_at &&
            !isSectionPage(rawTarget)))
          ? rawTarget
          : null;
      const safeTargetId = allowedTarget ? allowedTarget.id : null;

      setPinGate(null);
      setActivePageId(safeTargetId);
      setSidePeekPage(null);
      setSaveState((prev) => (prev === "saved" ? "idle" : prev));

      if (historyMode === "push") {
        setNavHistory((prev) => {
          if (prev.stack[prev.index] === safeTargetId) return prev;
          const nextStack = [...prev.stack.slice(0, prev.index + 1), safeTargetId];
          return { stack: nextStack, index: nextStack.length - 1 };
        });
      }

      syncUrlQuery(allowedTarget?.slug ?? null);
    },
    [setSaveState]
  );

  const navigateToPage = useCallback(
    (pageId: string, pagesList?: WorkspacePage[]) => {
      navigateToTarget(pageId, pagesList, "push");
    },
    [navigateToTarget]
  );

  const navigateToHome = useCallback(() => {
    navigateToTarget(null, undefined, "push");
  }, [navigateToTarget]);

  // Reading progress bar (2px top, GPU-composited via DOM ref) and Scroll-to-Top button.
  useEffect(() => {
    if (typeof window === "undefined") return;
    let rafId: number | null = null;

    function updateScrollMetrics() {
      rafId = null;
      const scrollTop = window.scrollY || document.documentElement.scrollTop || 0;
      const scrollHeight =
        document.documentElement.scrollHeight - window.innerHeight;
      const ratio =
        scrollHeight > 120
          ? Math.max(0, Math.min(1, scrollTop / scrollHeight))
          : 0;
      if (readingBarRef.current) {
        readingBarRef.current.style.transform = `scaleX(${ratio})`;
        readingBarRef.current.style.opacity = ratio > 0 ? "1" : "0";
      }
      setShowScrollTop(scrollTop > 360);
    }

    function onScroll() {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(updateScrollMetrics);
    }

    updateScrollMetrics();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [activePageId]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    setIsShareReadOnly(
      params.get("share") === "1" || params.get("view") === "readonly"
    );
  }, []);

  useEffect(() => {
    let active = true;

    async function bootstrap() {
      const [savedTheme, marks, authState] = await Promise.all([
        getDevicePreference("theme"),
        getAllPageMarks(),
        getCurrentAuthState(),
      ]);

      if (!active) return;

      const storedLocalTheme =
        typeof window !== "undefined"
          ? window.localStorage.getItem("cloudnote_theme")
          : null;
      const resolvedTheme: ThemeMode =
        savedTheme === "light" || savedTheme === "dark"
          ? savedTheme
          : storedLocalTheme === "light" || storedLocalTheme === "dark"
            ? storedLocalTheme
            : "dark";
      applyTheme(resolvedTheme);

      setPageMarks(marks);
      setAuth(authState);

      const includeDrafts = authState.role === "admin";
      const dexieCached = await getCachedPages(includeDrafts);
      const cached =
        dexieCached.length > 0
          ? dexieCached
          : loadOfflinePagesSnapshot(includeDrafts);

      if (active && cached.length > 0) {
        const cachedById = new Map(cached.map((item) => [item.id, item]));
        const accessible = cached.filter((item) =>
          isPageAccessibleToRole(item, cachedById, authState.role)
        );
        setPages(cached);

        const urlSlug =
          typeof window !== "undefined"
            ? new URLSearchParams(window.location.search).get("page")
            : null;
        const matched = urlSlug
          ? accessible.find((item) => item.slug === urlSlug)
          : null;

        if (matched) {
          setActivePageId(matched.id);
          setStatus("ready");
        } else if (!urlSlug || !navigator.onLine) {
          if (urlSlug && !navigator.onLine) {
            syncUrlQuery(null);
          }
          setStatus("ready");
        }
      }

      await syncFromSupabase(includeDrafts, !includeDrafts);
    }

    void bootstrap();
    return () => {
      active = false;
    };
  }, [applyTheme, setStatus, syncFromSupabase]);

  // Global keyboard shortcuts: Ctrl+K, Ctrl+Shift+F
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      const mod = event.ctrlKey || event.metaKey;
      if (mod && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommandOpen((prev) => !prev);
        return;
      }
      if (mod && event.shiftKey && event.key.toLowerCase() === "f") {
        event.preventDefault();
        setFocusMode((prev) => !prev);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const pagesById = useMemo(
    () => new Map(pages.map((item) => [item.id, item])),
    [pages]
  );

  const contentPages = useMemo(
    () =>
      pages.filter(
        (item) =>
          isPageAccessibleToRole(item, pagesById, auth.role) ||
          (pinUnlockedIds.has(item.id) &&
            !item.deleted_at &&
            !isSectionPage(item))
      ),
    [pages, pagesById, auth.role, pinUnlockedIds]
  );

  const trashedPages = useMemo(
    () => pages.filter((item) => Boolean(item.deleted_at) && !isSectionPage(item)),
    [pages]
  );

  const rootFolders = useMemo(
    () =>
      contentPages.filter(
        (item) =>
          item.parent_id === null &&
          isPageAccessibleToRole(item, pagesById, auth.role)
      ),
    [contentPages, pagesById, auth.role]
  );

  const activePage = useMemo(
    () => contentPages.find((item) => item.id === activePageId) ?? null,
    [contentPages, activePageId]
  );

  useEffect(() => {
    if (status !== "ready") return;
    if (activePageId !== null && !contentPages.some((item) => item.id === activePageId)) {
      setActivePageId(null);
      setNavHistory({ stack: [null], index: 0 });
      syncUrlQuery(null);
    }
  }, [status, activePageId, contentPages]);

  const activePageIsFolder = useMemo(
    () => (activePage ? isFolderPage(activePage) : false),
    [activePage]
  );

  useEffect(() => {
    if (activePage && !activePageIsFolder && activePage.content_loaded === false) {
      void ensurePageContentLoaded(activePage.id);
    }
  }, [activePage, activePageIsFolder, ensurePageContentLoaded]);

  useEffect(() => {
    if (sidePeekPage && sidePeekPage.content_loaded === false) {
      void ensurePageContentLoaded(sidePeekPage.id);
    }
  }, [sidePeekPage, ensurePageContentLoaded]);

  const activeAncestors = useMemo(
    () => (activePage ? getAncestorChain(activePage, pagesById) : []),
    [activePage, pagesById]
  );

  const activeFolderSections = useMemo(
    () =>
      activePage && activePageIsFolder
        ? getFolderContentSections(activePage)
        : [],
    [activePage, activePageIsFolder]
  );

  const modalParentSections = useMemo(() => {
    if (!materialModal) return [];
    const parentId =
      materialModal.mode === "create"
        ? materialModal.parentId
        : materialModal.page.parent_id;
    if (!parentId) return [];
    const parentFolder = pagesById.get(parentId);
    return parentFolder ? getFolderContentSections(parentFolder) : [];
  }, [materialModal, pagesById]);

  useEffect(() => {
    setIsEditingTitle(false);
  }, [activePageId]);

  useEffect(() => {
    if (
      activePage &&
      focusTitleOnIdRef.current === activePage.id &&
      auth.role === "admin"
    ) {
      focusTitleOnIdRef.current = null;
      setIsEditingTitle(true);
      window.requestAnimationFrame(() => {
        titleInputRef.current?.focus();
        titleInputRef.current?.select();
      });
    }
  }, [activePage, auth.role]);

  useEffect(() => {
    if (isEditingTitle) {
      window.requestAnimationFrame(() => {
        titleInputRef.current?.focus();
      });
    }
  }, [isEditingTitle]);

  const activeMark: PageMark | null = useMemo(() => {
    if (!activePage) return null;
    return pageMarks[activePage.id] ?? createDefaultPageMark(activePage.id);
  }, [activePage, pageMarks]);

  const isPageLocked = Boolean(activeMark?.is_locked);
  const effectiveRole: AccessRole =
    auth.role === "admin" && !isPageLocked && !isOffline && !isShareReadOnly
      ? "admin"
      : "guest";

  const sidePeekChildPages = useMemo(() => {
    if (!sidePeekPage || !isFolderPage(sidePeekPage)) return [];
    return contentPages
      .filter((item) => item.parent_id === sidePeekPage.id)
      .sort(
        (a, b) =>
          a.position - b.position ||
          a.created_at.localeCompare(b.created_at)
      );
  }, [sidePeekPage, contentPages]);

  const updateMark = useCallback(
    async (
      pageId: string,
      patch: Partial<Omit<PageMark, "page_id" | "updated_at">>
    ) => {
      const updated = await upsertPageMark(pageId, patch);
      setPageMarks((prev) => ({ ...prev, [pageId]: updated }));
    },
    []
  );

  async function handleToggleTheme() {
    const next: ThemeMode = theme === "light" ? "dark" : "light";
    applyTheme(next);
    await setDevicePreference("theme", next);
  }

  async function handleLogout() {
    await flushPendingCloudSync();
    authRoleRef.current = "guest";
    await signOutAdmin();
    setAuth(GUEST_STATE);
    setHomeTab("public");
    setSyncMessage("Keluar dari Mode Admin. Kembali ke Mode Baca.");
    await syncFromSupabase(false, true);
  }

  async function handleAuthenticated(nextAuth: AuthState) {
    setAuth(nextAuth);
    setSyncMessage("Berhasil masuk sebagai Admin.");
    await syncFromSupabase(true);
  }

  async function persistAdminCreate(
    draft: Omit<WorkspacePage, "created_at" | "updated_at">,
    openAfterCreate = true,
    silent = false
  ): Promise<WorkspacePage | null> {
    setErrorMessage(null);
    try {
      const created = supabaseReady
        ? await createRemotePage(draft)
        : {
            ...draft,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          };
      await upsertCachedPage(created, { force: true });
      const nextPages = [...pagesRef.current, created];
      setPages(nextPages);
      saveOfflinePagesSnapshot(nextPages);
      if (openAfterCreate) {
        if (!isFolderPage(created)) {
          focusTitleOnIdRef.current = created.id;
        }
        navigateToPage(created.id, nextPages);
      }
      if (!silent) {
        setSyncMessage(`"${created.title}" ditambahkan.`);
      }
      return created;
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Gagal membuat halaman."
      );
      return null;
    }
  }

  async function persistAdminPatch(
    page: WorkspacePage,
    patch: Partial<
      Pick<
        WorkspacePage,
        | "parent_id"
        | "title"
        | "icon"
        | "cover_url"
        | "content_md"
        | "blocks"
        | "position"
        | "is_published"
        | "deleted_at"
      >
    >,
    successLabel: string
  ) {
    setErrorMessage(null);
    try {
      const updated = supabaseReady
        ? await updateRemotePage(page.id, patch)
        : { ...page, ...patch, updated_at: new Date().toISOString() };
      await upsertCachedPage(updated, { force: true });
      setPages((prev) => {
        const next = prev.map((item) => (item.id === updated.id ? updated : item));
        saveOfflinePagesSnapshot(next);
        return next;
      });
      if (patch.deleted_at && activePageId === page.id) {
        navigateToTarget(page.parent_id ?? null);
      }
      if (successLabel) {
        setSyncMessage(successLabel);
      }
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Gagal memperbarui halaman."
      );
    }
  }

  async function handleTogglePublish(target: WorkspacePage) {
    if (auth.role !== "admin") return;
    if (inFlightPublishIdsRef.current.has(target.id)) return;
    if (supabaseReady && isOffline) {
      setErrorMessage("Sedang offline. Status visibilitas hanya dapat diubah saat terhubung.");
      return;
    }
    setErrorMessage(null);
    const liveTarget =
      pagesRef.current.find((item) => item.id === target.id) ?? target;
    const nextPublished = !liveTarget.is_published;
    const allPages = pagesRef.current;
    const isFolder = isFolderPage(liveTarget);
    const affectedIds = isFolder
      ? new Set<string>([
          liveTarget.id,
          ...collectDescendantIds(liveTarget.id, allPages),
        ])
      : new Set<string>([liveTarget.id]);
    const targets = allPages.filter(
      (item) => affectedIds.has(item.id) && !item.deleted_at
    );
    if (targets.length === 0) return;

    inFlightPublishIdsRef.current.add(liveTarget.id);
    const now = new Date().toISOString();
    try {
      const targetIdList = targets.map((item) => item.id);
      const remoteRows = supabaseReady
        ? await updateRemotePagesPublishState(targetIdList, nextPublished)
        : [];
      const remoteById = new Map(remoteRows.map((row) => [row.id, row]));
      if (supabaseReady && remoteById.size === 0) {
        throw new Error("Tidak ada halaman yang diperbarui di Database.");
      }

      const updatedMap = new Map<string, WorkspacePage>();
      for (const item of targets) {
        if (supabaseReady && !remoteById.has(item.id)) continue;
        const remote = remoteById.get(item.id);
        const resolvedPublished = remote ? remote.is_published : nextPublished;
        const nextBlocks = mergePageDocMeta(item.blocks, {
          visibility: resolvedPublished ? "public" : "private",
          has_pin: false,
        });
        updatedMap.set(item.id, {
          ...item,
          is_published: resolvedPublished,
          blocks: nextBlocks,
          updated_at: remote ? remote.updated_at : now,
        });
      }

      await upsertCachedPages(Array.from(updatedMap.values()), { force: true });
      const nextPages = pagesRef.current.map(
        (item) => updatedMap.get(item.id) ?? item
      );
      pagesRef.current = nextPages;
      setPages(nextPages);
      saveOfflinePagesSnapshot(nextPages);
      setSidePeekPage((prev) =>
        prev ? updatedMap.get(prev.id) ?? prev : prev
      );

      const nextById = new Map(nextPages.map((p) => [p.id, p]));
      const hasPrivateAncestor =
        nextPublished &&
        getAncestorChain(liveTarget, nextById).some((anc) => !anc.is_published);
      const ancestorNote = hasPrivateAncestor
        ? " (catatan: folder induknya masih Pribadi)"
        : "";

      if (isFolder && updatedMap.size > 1) {
        setSyncMessage(
          nextPublished
            ? `Folder "${liveTarget.title}" & seluruh isinya diubah menjadi Public${ancestorNote}.`
            : `Folder "${liveTarget.title}" & seluruh isinya diubah menjadi Pribadi.`
        );
      } else {
        setSyncMessage(
          nextPublished
            ? `"${liveTarget.title}" diubah menjadi Public${ancestorNote}.`
            : `"${liveTarget.title}" diubah menjadi Pribadi (Lokal).`
        );
      }
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Gagal memperbarui status visibilitas."
      );
    } finally {
      inFlightPublishIdsRef.current.delete(liveTarget.id);
    }
  }

  async function handleChangeVisibility(
    target: WorkspacePage,
    nextMode: PageVisibilityMode,
    options?: { pin?: string; keepExistingPin?: boolean }
  ) {
    if (auth.role !== "admin") return;
    if (supabaseReady && isOffline) {
      throw new Error(
        "Sedang offline. Visibilitas hanya dapat diubah saat terhubung ke internet."
      );
    }

    const liveTarget =
      pagesRef.current.find((item) => item.id === target.id) ?? target;
    const allPages = pagesRef.current;
    const isFolder = isFolderPage(liveTarget);
    const affectedIds = isFolder
      ? new Set<string>([
          liveTarget.id,
          ...collectDescendantIds(liveTarget.id, allPages),
        ])
      : new Set<string>([liveTarget.id]);
    const targets = allPages.filter(
      (item) => affectedIds.has(item.id) && !item.deleted_at
    );
    if (targets.length === 0) return;

    const targetIds = targets.map((item) => item.id);
    const now = new Date().toISOString();
    const remoteRows = supabaseReady
      ? await setRemotePagesVisibility(targetIds, nextMode, options)
      : [];
    const remoteById = new Map(remoteRows.map((r) => [r.id, r]));

    const updatedMap = new Map<string, WorkspacePage>();
    for (const item of targets) {
      const remote = remoteById.get(item.id);
      const nextBlocks =
        remote?.blocks ??
        mergePageDocMeta(item.blocks, {
          visibility: nextMode,
          has_pin: nextMode === "pin",
        });
      updatedMap.set(item.id, {
        ...item,
        is_published: remote ? remote.is_published : nextMode === "public",
        blocks: nextBlocks,
        updated_at: remote ? remote.updated_at : now,
      });
    }

    await upsertCachedPages(Array.from(updatedMap.values()), { force: true });
    const nextPages = pagesRef.current.map(
      (item) => updatedMap.get(item.id) ?? item
    );
    pagesRef.current = nextPages;
    setPages(nextPages);
    saveOfflinePagesSnapshot(nextPages);
    setSidePeekPage((prev) =>
      prev ? updatedMap.get(prev.id) ?? prev : prev
    );

    const label =
      nextMode === "public"
        ? "Publik"
        : nextMode === "pin"
          ? "Dilindungi PIN"
          : "Pribadi";
    setSyncMessage(
      isFolder && updatedMap.size > 1
        ? `Visibilitas folder "${liveTarget.title}" & isinya diubah ke ${label}.`
        : `Visibilitas "${liveTarget.title}" diubah ke ${label}.`
    );
  }

  async function handleVerifyPinGate(pin: string) {
    if (!pinGate) return;
    const res = await verifyRemotePinUnlock({
      slug: pinGate.slug,
      pin,
    });
    const unlockedSet = new Set(pinUnlockedIdsRef.current);
    for (const p of res.pages) unlockedSet.add(p.id);
    pinUnlockedIdsRef.current = unlockedSet;
    setPinUnlockedIds(unlockedSet);
    try {
      window.sessionStorage.setItem(
        "cloudnote_pin_session",
        JSON.stringify(Array.from(unlockedSet))
      );
    } catch {
      // Ignore sessionStorage restrictions.
    }
    setPages((prev) => {
      const map = new Map(prev.map((item) => [item.id, item]));
      for (const p of res.pages) map.set(p.id, p);
      return Array.from(map.values());
    });
    const nextId = res.targetPageId ?? res.pages[0]?.id ?? null;
    setPinGate(null);
    if (nextId) {
      setActivePageId(nextId);
      setNavHistory({ stack: [nextId], index: 0 });
    }
    setSyncMessage("PIN terverifikasi. Konten dibuka dalam mode baca.");
  }

  async function handleExitPinSession() {
    try {
      window.sessionStorage.removeItem("cloudnote_pin_session");
      window.localStorage.removeItem("cloudnote_pin_session");
    } catch {
      // Ignore storage errors.
    }
    pinUnlockedIdsRef.current = new Set();
    setPinUnlockedIds(new Set());
    setPages((prev) => {
      const byId = new Map(prev.map((item) => [item.id, item]));
      const filtered = prev.filter((item) =>
        isPageAccessibleToRole(item, byId, authRoleRef.current)
      );
      pagesRef.current = filtered;
      return filtered;
    });
    setPinGate(null);
    setSidePeekPage(null);
    setActivePageId(null);
    setNavHistory({ stack: [null], index: 0 });
    syncUrlQuery(null);
    await clearRemotePinUnlockSession();
  }

  async function handleCreateFolderInline(title: string, isPublished: boolean) {
    if (auth.role !== "admin" || isOffline) return;
    await persistAdminCreate(
      {
        id: crypto.randomUUID(),
        parent_id: null,
        slug: buildSlug(title),
        title,
        icon: "lucide:Folder",
        cover_url: null,
        content_md: "",
        blocks: {
          type: "doc",
          content: [{ type: "paragraph" }],
        },
        position: pagesRef.current.length,
        is_published: isPublished,
        deleted_at: null,
      },
      false
    );
  }

  async function handleReorderFolder(
    orderedGroup: WorkspacePage[],
    index: number,
    direction: "up" | "down"
  ) {
    if (auth.role !== "admin" || isOffline) return;
    const targetIdx = direction === "up" ? index - 1 : index + 1;
    const current = orderedGroup[index];
    const neighbor = orderedGroup[targetIdx];
    if (!current || !neighbor) return;

    const currentPos = current.position === neighbor.position ? index : current.position;
    const neighborPos =
      current.position === neighbor.position ? targetIdx : neighbor.position;

    await Promise.all([
      persistAdminPatch(current, { position: neighborPos }, "Urutan folder diperbarui."),
      persistAdminPatch(neighbor, { position: currentPos }, "Urutan folder diperbarui."),
    ]);
  }

  function handleCreateMaterial(
    parentId: string,
    isPublished: boolean,
    title = "Materi Baru",
    icon: string | null = "lucide:FileText",
    kind: "file" | "folder" = "file",
    groupSectionId?: string
  ) {
    if (auth.role !== "admin") return;
    const parentPage = pagesRef.current.find((p) => p.id === parentId);
    const inheritedPublished = parentPage ? parentPage.is_published : isPublished;
    const defaultTitle = kind === "folder" ? "Sub-Folder Baru" : "Materi Baru";
    const cleanTitle = title.trim() || defaultTitle;
    const meta: Record<string, unknown> = {};
    if (kind === "folder") meta.is_folder = true;
    if (groupSectionId) meta.group_section_id = groupSectionId;
    void persistAdminCreate({
      id: crypto.randomUUID(),
      parent_id: parentId,
      slug: buildSlug(cleanTitle),
      title: cleanTitle,
      icon: icon ?? (kind === "folder" ? "lucide:Folder" : "lucide:FileText"),
      cover_url: null,
      content_md: "",
      blocks:
        Object.keys(meta).length > 0
          ? { type: "doc", content: [], blocks: [], meta }
          : { type: "doc", content: [], blocks: [] },
      position: pagesRef.current.length,
      is_published: inheritedPublished,
      deleted_at: null,
    });
  }

  async function handleCreateFolderSection(title: string) {
    if (auth.role !== "admin" || !activePage || !activePageIsFolder) return;
    const nextSections: FolderContentSection[] = [
      ...getFolderContentSections(activePage),
      { id: crypto.randomUUID(), title },
    ];
    const nextBlocks = mergePageDocMeta(activePage.blocks, {
      content_sections: nextSections,
    });
    await persistAdminPatch(
      activePage,
      { blocks: nextBlocks },
      `Section "${title}" ditambahkan.`
    );
  }

  async function handleRenameFolderSection(
    section: FolderContentSection,
    nextTitle: string
  ) {
    if (auth.role !== "admin" || !activePage || !activePageIsFolder) return;
    const nextSections = getFolderContentSections(activePage).map((s) =>
      s.id === section.id ? { ...s, title: nextTitle } : s
    );
    const nextBlocks = mergePageDocMeta(activePage.blocks, {
      content_sections: nextSections,
    });
    await persistAdminPatch(
      activePage,
      { blocks: nextBlocks },
      `Judul section diubah ke "${nextTitle}".`
    );
  }

  async function handleMoveFolderSection(
    index: number,
    direction: "up" | "down"
  ) {
    if (auth.role !== "admin" || !activePage || !activePageIsFolder) return;
    const current = [...getFolderContentSections(activePage)];
    const targetIdx = direction === "up" ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= current.length) return;
    const [moved] = current.splice(index, 1);
    if (!moved) return;
    current.splice(targetIdx, 0, moved);
    const nextBlocks = mergePageDocMeta(activePage.blocks, {
      content_sections: current,
    });
    await persistAdminPatch(
      activePage,
      { blocks: nextBlocks },
      "Urutan section diperbarui."
    );
  }

  async function handleDeleteFolderSection(section: FolderContentSection) {
    if (auth.role !== "admin" || !activePage || !activePageIsFolder) return;
    const affectedChildren = pagesRef.current.filter(
      (p) =>
        p.parent_id === activePage.id &&
        !p.deleted_at &&
        getItemGroupSectionId(p) === section.id
    );
    for (const child of affectedChildren) {
      const hydratedChild =
        child.content_loaded === false
          ? (await ensurePageContentLoaded(child.id)) ?? child
          : child;
      const nextChildBlocks = mergePageDocMeta(hydratedChild.blocks, {
        group_section_id: undefined,
      });
      await persistAdminPatch(hydratedChild, { blocks: nextChildBlocks }, "");
    }
    const nextSections = getFolderContentSections(activePage).filter(
      (s) => s.id !== section.id
    );
    const nextBlocks = mergePageDocMeta(activePage.blocks, {
      content_sections: nextSections,
    });
    await persistAdminPatch(
      activePage,
      { blocks: nextBlocks },
      `Section "${section.title}" dihapus. Seluruh file di dalamnya tetap aman.`
    );
  }

  async function handleApplyFolderBatch(parsed: ParsedBatchResult) {
    if (auth.role !== "admin" || !activePage || !activePageIsFolder) return;
    if (parsed.items.length === 0) return;
    if (supabaseReady && isOffline) {
      setErrorMessage(
        "Sedang offline. Menerapkan struktur AI ke Supabase membutuhkan koneksi internet."
      );
      return;
    }

    setErrorMessage(null);
    const hydratedFolder =
      activePage.content_loaded === false
        ? (await ensurePageContentLoaded(activePage.id)) ?? activePage
        : activePage;

    await savePageVersionSnapshot(
      hydratedFolder,
      "ai-batch",
      `Sebelum menerapkan ${parsed.items.length} file struktur AI`
    );

    const nextSections: FolderContentSection[] = [
      ...getFolderContentSections(hydratedFolder),
    ];
    const sectionByName = new Map<string, FolderContentSection>();
    for (const sec of nextSections) {
      sectionByName.set(sec.title.trim().toLowerCase(), sec);
    }

    let createdSections = 0;
    for (const group of parsed.sections) {
      const cleanName = group.section.trim();
      if (!cleanName) continue;
      const key = cleanName.toLowerCase();
      if (!sectionByName.has(key)) {
        const created: FolderContentSection = {
          id: crypto.randomUUID(),
          title: cleanName,
        };
        nextSections.push(created);
        sectionByName.set(key, created);
        createdSections += 1;
      }
    }

    const touchedPages: WorkspacePage[] = [];
    const nowIso = new Date().toISOString();

    try {
      if (createdSections > 0) {
        const nextFolderBlocks = mergePageDocMeta(hydratedFolder.blocks, {
          content_sections: nextSections,
        });
        const savedFolder = supabaseReady
          ? await updateRemotePage(hydratedFolder.id, { blocks: nextFolderBlocks })
          : {
              ...hydratedFolder,
              blocks: nextFolderBlocks,
              updated_at: nowIso,
              content_loaded: true,
            };
        touchedPages.push({ ...savedFolder, content_loaded: true });
      }

      const existingChildren = pagesRef.current.filter(
        (p) =>
          p.parent_id === hydratedFolder.id &&
          !p.deleted_at &&
          !isFolderPage(p)
      );
      const existingByKey = new Map<string, WorkspacePage>();
      let maxChildPos = -1;
      for (const child of existingChildren) {
        if (child.position > maxChildPos) maxChildPos = child.position;
        const secId = getItemGroupSectionId(child) ?? "";
        existingByKey.set(`${secId}::${child.title.trim().toLowerCase()}`, child);
      }

      let nextFallbackPos = maxChildPos + 1;
      let createdFiles = 0;
      let updatedFiles = 0;

      for (const group of parsed.sections) {
        const cleanSecName = group.section.trim();
        const targetSectionId = cleanSecName
          ? sectionByName.get(cleanSecName.toLowerCase())?.id ?? ""
          : "";

        for (const item of group.items) {
          const lookupKey = `${targetSectionId}::${item.title.trim().toLowerCase()}`;
          const existing = existingByKey.get(lookupKey);
          const contentMd = blocksToPlainText(item.blocks);
          const targetPosition =
            item.order !== null
              ? Math.max(0, Math.round(item.order))
              : nextFallbackPos++;

          if (existing) {
            const hydratedExisting =
              existing.content_loaded === false
                ? (await ensurePageContentLoaded(existing.id)) ?? existing
                : existing;
            await savePageVersionSnapshot(
              hydratedExisting,
              "ai-batch",
              `Sebelum diperbarui oleh Struktur AI (${hydratedFolder.title})`
            );
            const existingMeta = !Array.isArray(hydratedExisting.blocks)
              ? { ...(hydratedExisting.blocks?.meta ?? {}) }
              : {};
            if (targetSectionId) {
              existingMeta.group_section_id = targetSectionId;
            } else {
              delete existingMeta.group_section_id;
            }
            const nextDoc = serializeBlocksToDoc(
              item.blocks,
              Object.keys(existingMeta).length > 0 ? existingMeta : undefined
            );
            const patch = {
              title: item.title,
              icon: item.iconSpec,
              content_md: contentMd,
              blocks: nextDoc,
              position: targetPosition,
            };
            const saved = supabaseReady
              ? await updateRemotePage(hydratedExisting.id, patch)
              : {
                  ...hydratedExisting,
                  ...patch,
                  updated_at: new Date().toISOString(),
                  content_loaded: true,
                };
            const savedWithLoaded = { ...saved, content_loaded: true };
            touchedPages.push(savedWithLoaded);
            existingByKey.set(lookupKey, savedWithLoaded);
            updatedFiles += 1;
          } else {
            const nextDoc = serializeBlocksToDoc(
              item.blocks,
              targetSectionId ? { group_section_id: targetSectionId } : undefined
            );
            const draft = {
              id: crypto.randomUUID(),
              parent_id: hydratedFolder.id,
              slug: buildSlug(item.title),
              title: item.title,
              icon: item.iconSpec,
              cover_url: null,
              content_md: contentMd,
              blocks: nextDoc,
              position: targetPosition,
              is_published: hydratedFolder.is_published,
              deleted_at: null,
            };
            const created = supabaseReady
              ? await createRemotePage(draft)
              : {
                  ...draft,
                  created_at: new Date().toISOString(),
                  updated_at: new Date().toISOString(),
                  content_loaded: true,
                };
            const createdWithLoaded = { ...created, content_loaded: true };
            touchedPages.push(createdWithLoaded);
            existingByKey.set(lookupKey, createdWithLoaded);
            createdFiles += 1;
          }
        }
      }

      const summaryParts: string[] = [];
      if (createdFiles > 0) summaryParts.push(`${createdFiles} file dibuat`);
      if (updatedFiles > 0) summaryParts.push(`${updatedFiles} file diperbarui`);
      if (createdSections > 0) summaryParts.push(`${createdSections} section baru`);
      setSyncMessage(
        `Struktur AI diterapkan di "${hydratedFolder.title}": ${summaryParts.join(", ")}.`
      );
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Gagal menerapkan struktur batch AI ke folder."
      );
      throw error;
    } finally {
      if (touchedPages.length > 0) {
        try {
          await upsertCachedPages(touchedPages, { force: true });
        } catch {
          // Local cache write failure should not mask primary operation result.
        }
        const touchedById = new Map(touchedPages.map((p) => [p.id, p]));
        setPages((prev) => {
          const existingIds = new Set(prev.map((p) => p.id));
          const merged = prev.map((p) => touchedById.get(p.id) ?? p);
          for (const page of touchedPages) {
            if (!existingIds.has(page.id)) {
              merged.push(page);
            }
          }
          pagesRef.current = merged;
          saveOfflinePagesSnapshot(merged);
          return merged;
        });
      }
    }
  }

  async function handleRestoreBackupPages(
    restoredPages: WorkspacePage[],
    restoredMarks?: PageMark[],
    restoredPrefs?: Array<{ key: string; value: string; updated_at: string }>
  ) {
    if (auth.role !== "admin") return;
    if (inFlightTransferRef.current) return;
    if (supabaseReady && isOffline) {
      setErrorMessage("Sedang offline. Restore database ke Supabase membutuhkan koneksi internet.");
      return;
    }
    inFlightTransferRef.current = true;
    setErrorMessage(null);
    try {
      const byId = new Map(restoredPages.map((p) => [p.id, p]));
      const depthCache = new Map<string, number>();
      const calcDepth = (id: string, seen = new Set<string>()): number => {
        if (depthCache.has(id)) return depthCache.get(id)!;
        const node = byId.get(id);
        if (!node || !node.parent_id || !byId.has(node.parent_id) || seen.has(id)) {
          depthCache.set(id, 0);
          return 0;
        }
        seen.add(id);
        const d = 1 + calcDepth(node.parent_id, seen);
        depthCache.set(id, d);
        return d;
      };
      const ordered = [...restoredPages].sort(
        (a, b) => calcDepth(a.id) - calcDepth(b.id) || a.position - b.position
      );

      setTransferProgress({
        mode: "import",
        current: 0,
        total: ordered.length,
        label: "Menyiapkan pemulihan database...",
      });

      const finalPages: WorkspacePage[] = [];
      for (let i = 0; i < ordered.length; i += 1) {
        const item = ordered[i]!;
        setTransferProgress({
          mode: "import",
          current: i + 1,
          total: ordered.length,
          label: item.title,
        });

        if (supabaseReady) {
          const saved = await upsertRemotePage({
            id: item.id,
            parent_id: item.parent_id,
            slug: item.slug,
            title: item.title,
            icon: item.icon,
            cover_url: item.cover_url,
            content_md: item.content_md,
            blocks: item.blocks,
            position: item.position,
            is_published: item.is_published,
            deleted_at: item.deleted_at,
          });
          finalPages.push(saved);
        } else {
          finalPages.push({ ...item, content_loaded: true });
        }
      }

      await replaceCachedPages(finalPages);
      pagesRef.current = finalPages;
      setPages(finalPages);
      saveOfflinePagesSnapshot(finalPages);

      if (
        (restoredMarks && restoredMarks.length > 0) ||
        (restoredPrefs && restoredPrefs.length > 0)
      ) {
        await replacePageMarksAndPreferences(
          restoredMarks ?? [],
          restoredPrefs ?? []
        );
        const reloadedMarks = await getAllPageMarks();
        setPageMarks(reloadedMarks);
        const themePref = restoredPrefs?.find((p) => p.key === "theme")?.value;
        if (themePref === "light" || themePref === "dark") {
          applyTheme(themePref);
        }
      }

      setSyncMessage(
        `Restore selesai: ${finalPages.length} item database berhasil dipulihkan.`
      );
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Sebagian halaman gagal dipulihkan ke Database."
      );
    } finally {
      inFlightTransferRef.current = false;
      setTransferProgress(null);
    }
  }

  async function handleDuplicatePage(page: WorkspacePage) {
    if (auth.role !== "admin") return;
    const source =
      page.content_loaded === false
        ? (await ensurePageContentLoaded(page.id)) ?? page
        : page;
    const title = `${source.title} (Salinan)`;
    const existingMeta = !Array.isArray(source.blocks)
      ? source.blocks?.meta
      : undefined;
    const clonedBlocks = serializeBlocksToDoc(
      cloneBlocksWithFreshIds(parseBlocksFromPage(source)),
      existingMeta
    );
    await persistAdminCreate(
      {
        id: crypto.randomUUID(),
        parent_id: source.parent_id,
        slug: buildSlug(title),
        title,
        icon: source.icon,
        cover_url: source.cover_url,
        content_md: source.content_md,
        blocks: clonedBlocks,
        position: pagesRef.current.length,
        is_published: source.is_published,
        deleted_at: null,
      },
      false
    );
  }

  async function handleMoveToTrash(page: WorkspacePage) {
    if (auth.role !== "admin") return;
    setErrorMessage(null);
    const allPages = pagesRef.current;
    const isFolder = isFolderPage(page);
    const affectedIds = isFolder
      ? collectSubtreeIds(allPages, [page.id])
      : new Set<string>([page.id]);
    const targets = allPages.filter(
      (item) => affectedIds.has(item.id) && !item.deleted_at
    );
    if (targets.length === 0) return;

    const deletedAt = new Date().toISOString();
    try {
      const updatedMap = new Map<string, WorkspacePage>();
      for (const item of targets) {
        const updated = supabaseReady
          ? await updateRemotePage(item.id, { deleted_at: deletedAt })
          : { ...item, deleted_at: deletedAt, updated_at: deletedAt };
        updatedMap.set(updated.id, updated);
      }

      await upsertCachedPages(Array.from(updatedMap.values()), { force: true });
      setPages((prev) => {
        const next = prev.map((item) => updatedMap.get(item.id) ?? item);
        saveOfflinePagesSnapshot(next);
        return next;
      });

      if (activePageId && affectedIds.has(activePageId)) {
        navigateToTarget(page.parent_id ?? null);
      }
      if (sidePeekPage && affectedIds.has(sidePeekPage.id)) {
        setSidePeekPage(null);
      }

      const childCount = Math.max(0, targets.length - 1);
      setSyncMessage(
        childCount > 0
          ? `"${page.title}" beserta ${childCount} item di dalamnya dipindahkan ke Sampah.`
          : `"${page.title}" dipindahkan ke Sampah.`
      );
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Gagal memindahkan ke Sampah."
      );
    }
  }

  async function handleRestoreFromTrash(page: WorkspacePage) {
    if (auth.role !== "admin") return;
    setErrorMessage(null);
    const allPages = pagesRef.current;
    const target = allPages.find((item) => item.id === page.id) ?? page;
    const activeFolders = allPages.filter(
      (item) => !item.deleted_at && isFolderPage(item)
    );
    const parentIsActive = Boolean(
      target.parent_id && activeFolders.some((f) => f.id === target.parent_id)
    );
    const fallbackFolder = activeFolders[0] ?? null;
    const now = new Date().toISOString();

    try {
      if (isFolderPage(target)) {
        const subtreeIds = collectSubtreeIds(allPages, [target.id]);
        const targets = allPages.filter(
          (item) => subtreeIds.has(item.id) && Boolean(item.deleted_at)
        );
        const updatedMap = new Map<string, WorkspacePage>();
        for (const item of targets) {
          const patch =
            item.id === target.id && target.parent_id !== null && !parentIsActive
              ? { deleted_at: null, parent_id: null }
              : { deleted_at: null };
          const updated = supabaseReady
            ? await updateRemotePage(item.id, patch)
            : { ...item, ...patch, updated_at: now };
          updatedMap.set(updated.id, updated);
        }
        await upsertCachedPages(Array.from(updatedMap.values()), { force: true });
        setPages((prev) => {
          const next = prev.map((item) => updatedMap.get(item.id) ?? item);
          saveOfflinePagesSnapshot(next);
          return next;
        });
        const childCount = Math.max(0, targets.length - 1);
        setSyncMessage(
          childCount > 0
            ? `Folder "${target.title}" beserta ${childCount} item di dalamnya dipulihkan dari Sampah.`
            : `"${target.title}" dipulihkan dari Sampah.`
        );
        return;
      }

      const patch = parentIsActive
        ? { deleted_at: null }
        : { deleted_at: null, parent_id: fallbackFolder ? fallbackFolder.id : null };

      const updated = supabaseReady
        ? await updateRemotePage(target.id, patch)
        : { ...target, ...patch, updated_at: now };
      await upsertCachedPage(updated, { force: true });
      setPages((prev) => {
        const next = prev.map((item) => (item.id === updated.id ? updated : item));
        saveOfflinePagesSnapshot(next);
        return next;
      });
      setSyncMessage(
        parentIsActive
          ? `"${target.title}" dipulihkan dari Sampah.`
          : fallbackFolder
            ? `"${target.title}" dipulihkan ke folder "${fallbackFolder.title}".`
            : `"${target.title}" dipulihkan dari Sampah.`
      );
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Gagal memulihkan halaman."
      );
    }
  }

  async function handleDeletePermanent(page: WorkspacePage) {
    if (auth.role !== "admin") return;
    setErrorMessage(null);
    const allPages = pagesRef.current;
    const allById = new Map(allPages.map((p) => [p.id, p]));
    const idsToDelete = collectSubtreeIds(allPages, [page.id]);
    const orderedTargets = allPages
      .filter((item) => idsToDelete.has(item.id))
      .sort((a, b) => getPageDepth(b, allById) - getPageDepth(a, allById));

    try {
      for (const item of orderedTargets) {
        if (supabaseReady) {
          try {
            await deleteRemotePagePermanently(item.id);
          } catch {
            // Row may already be deleted via DB ON DELETE CASCADE.
          }
        }
        await removeCachedPage(item.id);
      }
      setPages((prev) => {
        const next = prev.filter((item) => !idsToDelete.has(item.id));
        saveOfflinePagesSnapshot(next);
        return next;
      });
      if (activePageId && idsToDelete.has(activePageId)) {
        navigateToHome();
      }
      if (sidePeekPage && idsToDelete.has(sidePeekPage.id)) {
        setSidePeekPage(null);
      }
      const childCount = Math.max(0, orderedTargets.length - 1);
      setSyncMessage(
        childCount > 0
          ? `"${page.title}" beserta ${childCount} file materi dihapus permanen.`
          : `"${page.title}" dihapus permanen.`
      );
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Gagal menghapus halaman."
      );
    }
  }

  async function handleCopyLink(page: WorkspacePage, readOnlyShare = true) {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    url.searchParams.set("page", page.slug);
    if (readOnlyShare) {
      url.searchParams.set("share", "1");
    } else {
      url.searchParams.delete("share");
    }
    try {
      await navigator.clipboard?.writeText(url.toString());
      setSyncMessage(`Tautan baca "${page.title}" disalin.`);
    } catch {
      setErrorMessage("Browser menolak akses papan klip untuk menyalin tautan.");
    }
  }

  async function handleExportMikrotikRsc(page: WorkspacePage) {
    const source =
      page.content_loaded === false
        ? (await ensurePageContentLoaded(page.id)) ?? page
        : page;
    const script = blocksToMikrotikRsc(source.title, parseBlocksFromPage(source));
    if (!script) {
      setSyncMessage(
        `Tidak ada perintah CLI MikroTik/WinBox pada halaman "${source.title}".`
      );
      return;
    }
    downloadTextFile(`${source.slug}.rsc`, script, "text/plain");
    setSyncMessage(`Script RouterOS "${source.slug}.rsc" berhasil diekspor.`);
  }

  async function handleSavePreAiSnapshot(
    reason: "ai-notes" | "bulk-replace",
    summary: string
  ) {
    if (!activePage || activePageIsFolder) return;
    const hydrated =
      activePage.content_loaded === false
        ? (await ensurePageContentLoaded(activePage.id)) ?? activePage
        : activePage;
    await savePageVersionSnapshot(hydrated, reason, summary);
  }

  async function handleRestoreVersion(snapshot: PageVersionSnapshot) {
    if (auth.role !== "admin" || !activePage) return;
    const hydrated =
      activePage.content_loaded === false
        ? (await ensurePageContentLoaded(activePage.id)) ?? activePage
        : activePage;
    await savePageVersionSnapshot(
      hydrated,
      "restore",
      `Backup sebelum pulihkan versi ${new Date(snapshot.created_at).toLocaleTimeString("id-ID")}`
    );

    const restoredBlocks = cloneBlocksWithFreshIds(
      parseBlocksFromPage({
        ...hydrated,
        title: snapshot.title,
        content_md: snapshot.content_md,
        blocks: snapshot.blocks,
      })
    );
    const currentMeta = !Array.isArray(hydrated.blocks)
      ? hydrated.blocks?.meta
      : undefined;
    const nextDoc = serializeBlocksToDoc(restoredBlocks, currentMeta);
    const nextContentMd =
      blocksToPlainText(restoredBlocks) || snapshot.content_md;

    await persistAdminPatch(
      hydrated,
      {
        title: snapshot.title,
        blocks: nextDoc,
        content_md: nextContentMd,
      },
      `Versi "${snapshot.title}" berhasil dipulihkan.`
    );
    setEditorRevision((prev) => prev + 1);
  }

  const handleSaveEditorContent = useCallback(
    (pageId: string, json: TiptapDocument, plainText: string) => {
      const now = new Date().toISOString();
      const existing = pagesRef.current.find((item) => item.id === pageId);
      const existingMeta =
        existing && !Array.isArray(existing.blocks)
          ? existing.blocks?.meta
          : undefined;
      const mergedDoc: TiptapDocument = existingMeta
        ? { ...json, meta: existingMeta }
        : json;
      if (existing) {
        void upsertCachedPage({
          ...existing,
          blocks: mergedDoc,
          content_md: plainText,
          updated_at: now,
        });
      }
      setPages((prev) => {
        const next = prev.map((item) =>
          item.id === pageId
            ? {
                ...item,
                blocks: mergedDoc,
                content_md: plainText,
                updated_at: now,
              }
            : item
        );
        saveOfflinePagesSnapshot(next);
        return next;
      });
      scheduleCloudSync(pageId, { blocks: mergedDoc, content_md: plainText });
    },
    [scheduleCloudSync]
  );

  const handleTitleChange = useCallback(
    (page: WorkspacePage, nextTitle: string) => {
      const now = new Date().toISOString();
      const updated: WorkspacePage = {
        ...page,
        title: nextTitle,
        updated_at: now,
      };
      setPages((prev) =>
        prev.map((item) => (item.id === page.id ? updated : item))
      );
      void upsertCachedPage(updated);
      scheduleCloudSync(page.id, { title: nextTitle });
    },
    [scheduleCloudSync]
  );

  async function handleResetLocalMarks() {
    await resetAllDeviceMarks();
    setPageMarks({});
    setSyncMessage("Penanda baca, pin, dan preferensi lokal perangkat ini direset.");
  }

  async function hydratePagesList(
    targets: WorkspacePage[],
    onProgress?: (done: number, total: number, label: string) => void
  ): Promise<WorkspacePage[]> {
    const out: WorkspacePage[] = [];
    const total = targets.length;
    const BATCH_SIZE = 3;
    let done = 0;

    for (let i = 0; i < total; i += BATCH_SIZE) {
      const slice = targets.slice(i, i + BATCH_SIZE);
      const hydratedBatch = await Promise.all(
        slice.map(async (page) => {
          const result =
            page.content_loaded === false
              ? (await ensurePageContentLoaded(page.id)) ?? page
              : page;
          done += 1;
          onProgress?.(done, total, result.title);
          return result;
        })
      );
      out.push(...hydratedBatch);
    }
    return out;
  }

  async function handleExportContextJson() {
    if (inFlightTransferRef.current) return;
    inFlightTransferRef.current = true;
    setErrorMessage(null);

    try {
      if (!activePage) {
        setTransferProgress({
          mode: "export",
          current: 0,
          total: Math.max(1, pagesRef.current.length),
          label: "Mengambil daftar database...",
        });

        const includeDrafts = authRoleRef.current === "admin";
        const sourceList =
          supabaseReady && !isOffline
            ? await mergeRemotePageSummaries(await fetchRemotePageSummaries(includeDrafts))
            : pagesRef.current;

        const total = sourceList.length;
        setTransferProgress({
          mode: "export",
          current: 0,
          total: Math.max(1, total),
          label: "Mengunduh konten halaman...",
        });

        const hydratedAll = await hydratePagesList(
          sourceList,
          (done, count, title) => {
            setTransferProgress({
              mode: "export",
              current: done,
              total: count,
              label: title,
            });
          }
        );

        const [marksMap, preferences] = await Promise.all([
          getAllPageMarks(),
          getAllDevicePreferences(),
        ]);

        await replaceCachedPages(hydratedAll);
        pagesRef.current = hydratedAll;
        setPages(hydratedAll);
        saveOfflinePagesSnapshot(hydratedAll);

        const json = buildJsonBackup(hydratedAll, {
          scope: "workspace",
          rootTitle: "CLOUDNOTE Full Database",
          pageMarks: Object.values(marksMap),
          preferences,
        });
        downloadTextFile(buildExportFilename("workspace"), json, "application/json");
        setSyncMessage(
          `Export semua database selesai (${hydratedAll.length} item lengkap).`
        );
        return;
      }

      if (activePageIsFolder) {
        const descendantIds = collectDescendantIds(activePage.id, pagesRef.current);
        const subtreeIds = new Set<string>([activePage.id, ...descendantIds]);
        const subtree = pagesRef.current.filter(
          (item) => subtreeIds.has(item.id) && !item.deleted_at
        );
        setTransferProgress({
          mode: "export",
          current: 0,
          total: Math.max(1, subtree.length),
          label: activePage.title,
        });
        const hydratedSubtree = await hydratePagesList(
          subtree,
          (done, count, title) => {
            setTransferProgress({
              mode: "export",
              current: done,
              total: count,
              label: title,
            });
          }
        );
        const json = buildJsonBackup(hydratedSubtree, {
          scope: "folder",
          rootTitle: activePage.title,
        });
        downloadTextFile(
          buildExportFilename("folder", activePage.title),
          json,
          "application/json"
        );
        setSyncMessage(
          `Export folder "${activePage.title}" (${hydratedSubtree.length} item lengkap) berhasil diunduh.`
        );
        return;
      }

      const hydrated =
        activePage.content_loaded === false
          ? (await ensurePageContentLoaded(activePage.id)) ?? activePage
          : activePage;
      const json = buildJsonBackup([hydrated], {
        scope: "file",
        rootTitle: hydrated.title,
      });
      downloadTextFile(
        buildExportFilename("file", hydrated.title),
        json,
        "application/json"
      );
      setSyncMessage(`Export file "${hydrated.title}" berhasil diunduh.`);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Gagal mengekspor data JSON."
      );
    } finally {
      inFlightTransferRef.current = false;
      setTransferProgress(null);
    }
  }

  async function importPagesUnderFolder(
    targetFolder: WorkspacePage | null,
    importedPages: WorkspacePage[],
    scope?: "workspace" | "folder" | "file",
    defaultGroupSectionId?: string
  ): Promise<number> {
    const liveImported = importedPages.filter((p) => !p.deleted_at);
    if (liveImported.length === 0) return 0;

    const importedIdSet = new Set(liveImported.map((p) => p.id));
    const bundleRoots = liveImported.filter(
      (p) => !p.parent_id || !importedIdSet.has(p.parent_id)
    );

    const inheritedPublished = targetFolder
      ? targetFolder.is_published
      : homeTab === "public";

    let itemsToCreate = liveImported;
    let flattenedRootId: string | null = null;
    const sectionIdRemap = new Map<string, string>();

    if (
      targetFolder &&
      scope === "folder" &&
      bundleRoots.length === 1 &&
      isFolderPage(bundleRoots[0]!) &&
      (liveImported.length > 1 ||
        getFolderContentSections(bundleRoots[0]!).length > 0)
    ) {
      const rootFolder = bundleRoots[0]!;
      flattenedRootId = rootFolder.id;
      itemsToCreate = liveImported.filter((p) => p.id !== rootFolder.id);

      const importedSections = getFolderContentSections(rootFolder);
      if (importedSections.length > 0) {
        const existingSections = getFolderContentSections(targetFolder);
        const addedSections: FolderContentSection[] = importedSections.map((sec) => {
          const newSecId = crypto.randomUUID();
          sectionIdRemap.set(sec.id, newSecId);
          return { id: newSecId, title: sec.title };
        });
        const nextFolderBlocks = mergePageDocMeta(targetFolder.blocks, {
          content_sections: [...existingSections, ...addedSections],
        });
        await persistAdminPatch(targetFolder, { blocks: nextFolderBlocks }, "");
      }
    }

    if (itemsToCreate.length === 0) return 0;

    const idMap = new Map<string, string>();
    for (const item of itemsToCreate) {
      idMap.set(item.id, crypto.randomUUID());
    }

    const itemById = new Map(itemsToCreate.map((item) => [item.id, item]));
    const depthCache = new Map<string, number>();
    const calcDepth = (id: string, seen = new Set<string>()): number => {
      if (depthCache.has(id)) return depthCache.get(id)!;
      const node = itemById.get(id);
      if (!node || !node.parent_id || !itemById.has(node.parent_id) || seen.has(id)) {
        depthCache.set(id, 0);
        return 0;
      }
      seen.add(id);
      const d = 1 + calcDepth(node.parent_id, seen);
      depthCache.set(id, d);
      return d;
    };
    const ordered = [...itemsToCreate].sort(
      (a, b) => calcDepth(a.id) - calcDepth(b.id) || a.position - b.position
    );

    const basePosition = pagesRef.current.length;
    const createdList: WorkspacePage[] = [];

    for (let idx = 0; idx < ordered.length; idx += 1) {
      const item = ordered[idx]!;
      const newId = idMap.get(item.id)!;
      const isDirectUnderTarget =
        !item.parent_id ||
        item.parent_id === flattenedRootId ||
        !idMap.has(item.parent_id);
      const nextParentId = isDirectUnderTarget
        ? targetFolder?.id ?? null
        : idMap.get(item.parent_id!) ?? targetFolder?.id ?? null;

      let parsedBlocks = parseBlocksFromPage(item);
      if (parsedBlocks.length === 0 && (item.content_md ?? "").trim()) {
        parsedBlocks = parseAiMarkdownToBlocks(item.content_md);
      }
      const freshBlocks = cloneBlocksWithFreshIds(parsedBlocks);
      const existingMeta = !Array.isArray(item.blocks) ? item.blocks?.meta : undefined;
      const nextMeta: Record<string, unknown> = existingMeta ? { ...existingMeta } : {};

      if (isDirectUnderTarget && targetFolder) {
        if (isFolderPage(item)) {
          nextMeta.is_folder = true;
        }
        const origSecId = getItemGroupSectionId(item);
        if (origSecId && sectionIdRemap.has(origSecId)) {
          nextMeta.group_section_id = sectionIdRemap.get(origSecId);
        } else if (defaultGroupSectionId && !origSecId) {
          nextMeta.group_section_id = defaultGroupSectionId;
        } else if (origSecId && !sectionIdRemap.has(origSecId)) {
          delete nextMeta.group_section_id;
        }
      }

      const nextDoc = serializeBlocksToDoc(
        freshBlocks,
        Object.keys(nextMeta).length > 0 ? (nextMeta as TiptapDocument["meta"]) : undefined
      );
      const plainText =
        blocksToPlainText(freshBlocks) || (item.content_md ?? "").trim();

      const draft: Omit<WorkspacePage, "created_at" | "updated_at"> = {
        id: newId,
        parent_id: nextParentId,
        slug: buildSlug(item.title),
        title: item.title,
        icon: item.icon,
        cover_url: item.cover_url,
        content_md: plainText,
        blocks: nextDoc,
        position: basePosition + idx,
        is_published: inheritedPublished,
        deleted_at: null,
      };

      const created = supabaseReady
        ? await createRemotePage(draft)
        : {
            ...draft,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            content_loaded: true,
          };
      createdList.push(created);
    }

    await upsertCachedPages(createdList, { force: true });
    setPages((prev) => {
      const next = [...prev, ...createdList];
      pagesRef.current = next;
      saveOfflinePagesSnapshot(next);
      return next;
    });
    return createdList.length;
  }

  async function handleContextJsonFileSelected(
    event: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || auth.role !== "admin") return;
    if (supabaseReady && isOffline) {
      setErrorMessage("Sedang offline. Import JSON hanya dapat dilakukan saat terhubung.");
      return;
    }

    setErrorMessage(null);
    try {
      const rawText = await file.text();
      const {
        scope,
        pages: importedPages,
        pageMarks: importedMarks,
        preferences: importedPrefs,
      } = parseBackupSnapshotFull(rawText);
      const liveImported = importedPages.filter((p) => !p.deleted_at);

      if (!activePage) {
        await handleRestoreBackupPages(importedPages, importedMarks, importedPrefs);
        return;
      }

      if (liveImported.length === 0) {
        throw new Error("File JSON tidak berisi halaman aktif untuk diimpor.");
      }

      if (activePageIsFolder) {
        const count = await importPagesUnderFolder(activePage, liveImported, scope);
        setSyncMessage(
          `Berhasil mengimpor ${count} item ke folder "${activePage.title}".`
        );
        return;
      }

      const contentCandidates = liveImported.filter((p) => !isFolderPage(p));
      if (liveImported.length === 1 || contentCandidates.length === 1) {
        const source = contentCandidates[0] ?? liveImported[0]!;
        let importedBlocks = parseBlocksFromPage(source);
        if (importedBlocks.length === 0 && (source.content_md ?? "").trim()) {
          importedBlocks = parseAiMarkdownToBlocks(source.content_md);
        }
        const freshBlocks = cloneBlocksWithFreshIds(importedBlocks);
        const existingMeta = !Array.isArray(activePage.blocks)
          ? activePage.blocks?.meta
          : undefined;
        const nextDoc = serializeBlocksToDoc(freshBlocks, existingMeta);
        const plainText =
          blocksToPlainText(freshBlocks) || (source.content_md ?? "").trim();

        await persistAdminPatch(
          activePage,
          { blocks: nextDoc, content_md: plainText },
          `Isi "${activePage.title}" diperbarui dari JSON (${freshBlocks.length} blok).`
        );
        setEditorRevision((prev) => prev + 1);
      } else {
        const parentFolder = activePage.parent_id
          ? pagesRef.current.find((p) => p.id === activePage.parent_id) ?? null
          : null;
        const count = await importPagesUnderFolder(
          parentFolder,
          liveImported,
          scope,
          getItemGroupSectionId(activePage)
        );
        setSyncMessage(
          parentFolder
            ? `Berhasil mengimpor ${count} item ke folder "${parentFolder.title}".`
            : `Berhasil mengimpor ${count} item ke Beranda.`
        );
      }
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Gagal mengimpor file JSON."
      );
    }
  }

  const canvasFontClass =
    activeMark?.font_family === "serif"
      ? "font-editorial"
      : activeMark?.font_family === "mono"
        ? "font-code"
        : "";
  const activeFontSize: PageFontSize =
    activeMark?.font_size ?? (activeMark?.small_text ? "sm" : "md");
  const canvasWidthClass = activePage
    ? activeMark?.full_width
      ? "md:max-w-[92vw] lg:max-w-6xl"
      : "md:max-w-2xl lg:max-w-3xl"
    : "md:max-w-2xl lg:max-w-4xl xl:max-w-5xl";
  const canvasTextSizeClass =
    activeFontSize === "sm"
      ? "text-sm"
      : activeFontSize === "lg"
        ? "text-lg"
        : "text-base";

  const canGoForward = navHistory.index < navHistory.stack.length - 1;

  const handleHistoryBack = useCallback(() => {
    if (navHistory.index > 0) {
      const nextIndex = navHistory.index - 1;
      const targetId = navHistory.stack[nextIndex] ?? null;
      setNavHistory((prev) => ({ ...prev, index: nextIndex }));
      navigateToTarget(targetId, undefined, "skip");
      return;
    }
    if (activePage) {
      navigateToTarget(activePage.parent_id ?? null, undefined, "push");
    }
  }, [navHistory, activePage, navigateToTarget]);

  const handleHistoryForward = useCallback(() => {
    if (navHistory.index < navHistory.stack.length - 1) {
      const nextIndex = navHistory.index + 1;
      const targetId = navHistory.stack[nextIndex] ?? null;
      setNavHistory((prev) => ({ ...prev, index: nextIndex }));
      navigateToTarget(targetId, undefined, "skip");
    }
  }, [navHistory, navigateToTarget]);

  const activePageHeadings: TocHeading[] = useMemo(() => {
    if (!activePage || activePageIsFolder || activePage.content_loaded === false) {
      return [];
    }
    const blocks = parseBlocksFromPage(activePage);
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
  }, [activePage, activePageIsFolder]);

  const handleJumpToHeading = useCallback((headingIndex: number) => {
    const els = document.querySelectorAll("[data-heading-block]");
    els[headingIndex]?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  const activeFolderMaterials = useMemo(() => {
    if (!activePage || !activePageIsFolder) return [];
    return contentPages
      .filter((item) => item.parent_id === activePage.id)
      .sort(
        (a, b) =>
          a.position - b.position ||
          a.created_at.localeCompare(b.created_at)
      );
  }, [activePage, activePageIsFolder, contentPages]);

  const siblingNav = useMemo(() => {
    if (!activePage || activePageIsFolder) {
      return { prev: null, next: null };
    }
    const parentFolder = activePage.parent_id
      ? pagesById.get(activePage.parent_id) ?? null
      : null;
    const parentSections = parentFolder
      ? getFolderContentSections(parentFolder)
      : [];
    const sectionOrder = new Map(parentSections.map((s, i) => [s.id, i]));

    const getSectionRank = (item: WorkspacePage) => {
      const sid = getItemGroupSectionId(item);
      if (!sid) return -1;
      return sectionOrder.has(sid) ? sectionOrder.get(sid)! : -1;
    };

    const siblings = contentPages
      .filter(
        (item) => item.parent_id === activePage.parent_id && !isFolderPage(item)
      )
      .sort(
        (a, b) =>
          getSectionRank(a) - getSectionRank(b) ||
          a.position - b.position ||
          a.created_at.localeCompare(b.created_at)
      );
    const idx = siblings.findIndex((item) => item.id === activePage.id);
    if (idx === -1) return { prev: null, next: null };
    return {
      prev: idx > 0 ? siblings[idx - 1] ?? null : null,
      next: idx < siblings.length - 1 ? siblings[idx + 1] ?? null : null,
    };
  }, [activePage, activePageIsFolder, contentPages, pagesById]);

  async function handleReorderMaterial(
    groupItems: WorkspacePage[],
    index: number,
    direction: "up" | "down"
  ) {
    if (auth.role !== "admin") return;
    const targetIdx = direction === "up" ? index - 1 : index + 1;
    const current = groupItems[index];
    const neighbor = groupItems[targetIdx];
    if (!current || !neighbor) return;

    const currentPos = current.position === neighbor.position ? index : current.position;
    const neighborPos = current.position === neighbor.position ? targetIdx : neighbor.position;

    await Promise.all([
      persistAdminPatch(current, { position: neighborPos }, "Urutan materi diperbarui."),
      persistAdminPatch(neighbor, { position: currentPos }, "Urutan materi diperbarui."),
    ]);
  }

  return (
    <div className="flex min-h-dvh w-full flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {activePage && !activePageIsFolder && (
        <div
          aria-hidden="true"
          className="print-hidden pointer-events-none fixed left-0 top-0 z-50 h-[2px] w-full bg-transparent"
        >
          <div
            ref={readingBarRef}
            className="h-full w-full origin-left bg-[var(--accent)] opacity-0 transition-opacity duration-150 will-change-transform"
            style={{ transform: "scaleX(0)" }}
          />
        </div>
      )}

      <a
        href="#konten-utama"
        className="print-hidden sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-[6px] focus:bg-[var(--accent)] focus:px-4 focus:py-2 focus:text-sm focus:text-[var(--accent-contrast)]"
      >
        Lompat ke konten utama
      </a>

      <WorkspaceHeader
        role={auth.role}
        theme={theme}
        focusMode={focusMode}
        isOffline={isOffline}
        syncing={syncing}
        saveState={saveState}
        activePage={activePage}
        activePageIsFolder={activePageIsFolder}
        activeAncestors={activeAncestors}
        activeMark={activeMark}
        isPageLocked={isPageLocked}
        canGoForward={canGoForward}
        trashCount={trashedPages.length}
        supabaseReady={supabaseReady}
        onExitFocusMode={() => setFocusMode(false)}
        onNavigateHome={navigateToHome}
        onNavigatePage={navigateToPage}
        onHistoryBack={handleHistoryBack}
        onHistoryForward={handleHistoryForward}
        onRetryFailedCloudSaves={() => void retryFailedCloudSaves()}
        onTogglePublish={(page) => void handleTogglePublish(page)}
        onOpenCommand={() => setCommandOpen(true)}
        onOpenTools={() => setToolsModalOpen(true)}
        onOpenTrash={() => setTrashModalOpen(true)}
        onUpdateMark={(id, patch) => void updateMark(id, patch)}
        onSyncNow={() => void syncFromSupabase(auth.role === "admin")}
        onToggleTheme={() => void handleToggleTheme()}
        onOpenLogin={() => setLoginModalOpen(true)}
        onLogout={() => void handleLogout()}
        hasPinSession={auth.role === "guest" && pinUnlockedIds.size > 0}
        onExitPinSession={() => void handleExitPinSession()}
        onChangeFont={(font: PageFont) => {
          if (activePage) void updateMark(activePage.id, { font_family: font });
        }}
        onChangeFontSize={(size: PageFontSize) => {
          if (activePage) {
            void updateMark(activePage.id, {
              font_size: size,
              small_text: size === "sm",
            });
          }
        }}
        onToggleFullWidth={() => {
          if (activePage && activeMark) {
            void updateMark(activePage.id, { full_width: !activeMark.full_width });
          }
        }}
        onToggleFocusMode={() => setFocusMode((prev) => !prev)}
        onTogglePin={
          activePage && activeMark
            ? () => void updateMark(activePage.id, { is_pinned: !activeMark.is_pinned })
            : undefined
        }
        onToggleLock={
          activePage && activeMark
            ? () => {
                const nextLocked = !Boolean(activeMark.is_locked);
                void updateMark(activePage.id, { is_locked: nextLocked });
                setSyncMessage(
                  nextLocked
                    ? "Halaman dikunci ke Mode Baca."
                    : "Kunci halaman dibuka. Mode edit aktif."
                );
              }
            : undefined
        }
        onCopyLink={activePage ? () => void handleCopyLink(activePage, true) : undefined}
        onExportMikrotikRsc={
          activePage ? () => void handleExportMikrotikRsc(activePage) : undefined
        }
        onExportMarkdown={
          activePage
            ? () => {
                void (async () => {
                  const source =
                    activePage.content_loaded === false
                      ? (await ensurePageContentLoaded(activePage.id)) ?? activePage
                      : activePage;
                  const md = blocksToMarkdown(source.title, parseBlocksFromPage(source));
                  downloadTextFile(`${source.slug}.md`, md, "text/markdown");
                  setSyncMessage(`"${source.title}" diekspor ke Markdown.`);
                })();
              }
            : undefined
        }
        onExportContextJson={() => void handleExportContextJson()}
        onImportContextJson={
          auth.role === "admin"
            ? () => contextJsonInputRef.current?.click()
            : undefined
        }
        onPrintPage={activePage ? () => window.print() : undefined}
        onOpenVersionHistory={
          auth.role === "admin" && activePage && !activePageIsFolder
            ? () => setVersionHistoryOpen(true)
            : undefined
        }
        onEditTitleAndIcon={
          activePage
            ? () => setMaterialModal({ mode: "edit", page: activePage })
            : undefined
        }
        onInsertAllBlocksShowcase={
          activePage && !activePageIsFolder && !isPageLocked
            ? () => {
                void handleSavePreAiSnapshot(
                  "bulk-replace",
                  "Sebelum menyisipkan Template Uji Semua Blok"
                ).then(() => {
                  window.dispatchEvent(new CustomEvent("shanz:insert-showcase-blocks"));
                });
              }
            : undefined
        }
        onClearAllBlocks={
          activePage && !activePageIsFolder && !isPageLocked
            ? () => {
                void handleSavePreAiSnapshot(
                  "bulk-replace",
                  "Sebelum menghapus seluruh blok di halaman"
                ).then(() => {
                  window.dispatchEvent(new CustomEvent("shanz:clear-editor-blocks"));
                });
              }
            : undefined
        }
        onDuplicatePage={
          activePage ? () => void handleDuplicatePage(activePage) : undefined
        }
        onMoveToTrash={
          activePage ? () => void handleMoveToTrash(activePage) : undefined
        }
        onOpenStorageUsage={
          auth.role === "admin" ? () => setStorageUsageModalOpen(true) : undefined
        }
        onResetLocalMarks={() => void handleResetLocalMarks()}
      />

      <main
        id="konten-utama"
        className={`mx-auto w-full flex-1 px-4 sm:px-6 md:px-8 lg:px-10 ${
          activePage ? "py-6 sm:py-8 md:py-10 lg:py-12" : "pb-12 pt-0"
        } ${canvasWidthClass}`}
      >
        {errorMessage && (
          <div
            role="alert"
            className="mb-6 flex items-start gap-2.5 rounded-[8px] border border-[var(--danger)] bg-[var(--danger-bg)] p-4 text-sm text-[var(--danger)]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <div>
              <p className="font-medium">Terjadi kendala</p>
              <p className="mt-1">{errorMessage}</p>
            </div>
          </div>
        )}

        {activePage && activeMark ? (
          <article className={canvasFontClass}>
            <div className="flex flex-col gap-3">
              {effectiveRole === "admin" ? (
                <button
                  type="button"
                  onClick={() =>
                    activePage.parent_id !== null
                      ? setMaterialModal({ mode: "edit", page: activePage })
                      : setIconPickerPage(activePage)
                  }
                  aria-label={
                    activePageIsFolder
                      ? "Ubah ikon folder"
                      : "Ubah nama dan ikon file materi"
                  }
                  title={
                    activePageIsFolder
                      ? "Klik untuk ganti ikon & warna folder"
                      : "Klik untuk ubah nama, ikon & warna file materi"
                  }
                  className="flex h-12 w-12 items-center justify-center rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 text-[var(--accent)] transition-colors hover:border-[var(--accent)]/50 hover:bg-[var(--bg-hover)]"
                >
                  <PageIcon
                    icon={activePage.icon}
                    fallback={activePageIsFolder ? "folder" : "file"}
                    className="h-6 w-6"
                  />
                </button>
              ) : (
                <span className="flex h-12 w-12 items-center justify-center rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 text-[var(--accent)]">
                  <PageIcon
                    icon={activePage.icon}
                    fallback={activePageIsFolder ? "folder" : "file"}
                    className="h-6 w-6"
                  />
                </span>
              )}

              {effectiveRole === "admin" && isEditingTitle ? (
                <input
                  ref={titleInputRef}
                  id={`page-title-${activePage.id}`}
                  name="page-title"
                  type="text"
                  autoComplete="off"
                  value={activePage.title}
                  onChange={(event) =>
                    handleTitleChange(activePage, event.target.value)
                  }
                  onBlur={() => setIsEditingTitle(false)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === "Escape") {
                      event.preventDefault();
                      setIsEditingTitle(false);
                    }
                  }}
                  aria-label="Judul halaman"
                  placeholder="Judul tanpa nama"
                  className="font-editorial w-full bg-transparent text-2xl font-semibold leading-tight text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none sm:text-3xl md:text-4xl"
                />
              ) : effectiveRole === "admin" ? (
                <h1 className="min-w-0 font-editorial text-xl font-semibold leading-snug text-[var(--text-primary)] sm:text-3xl">
                  <button
                    type="button"
                    onClick={() => setIsEditingTitle(true)}
                    aria-label="Klik untuk mengedit judul halaman"
                    title="Klik untuk mengedit judul"
                    className="block w-full min-w-0 whitespace-normal break-words rounded-[4px] text-left leading-snug transition-colors hover:text-[var(--accent)] focus-visible:outline-none"
                  >
                    <span className={!activePage.title ? "text-[var(--text-secondary)]" : ""}>
                      {activePage.title || "Judul tanpa nama"}
                    </span>
                  </button>
                </h1>
              ) : (
                <h1 className="min-w-0 whitespace-normal break-words font-editorial text-xl font-semibold leading-snug text-[var(--text-primary)] sm:text-3xl">
                  {activePage.title}
                </h1>
              )}
            </div>

            <PageProperties
              updatedAt={activePage.updated_at}
              visibilityControl={
                effectiveRole === "admin" ? (
                  <VisibilitySelector
                    visibility={getPageVisibility(activePage)}
                    hasPin={
                      !Array.isArray(activePage.blocks) &&
                      Boolean(activePage.blocks?.meta?.has_pin)
                    }
                    isFolder={activePageIsFolder}
                    onApply={(mode, opts) =>
                      handleChangeVisibility(activePage, mode, opts)
                    }
                  />
                ) : undefined
              }
              onCopyShareLink={() => void handleCopyLink(activePage, true)}
              extra={
                activePageHeadings.length > 0 ? (
                  <MobileTocButton
                    headings={activePageHeadings}
                    onJumpToHeading={handleJumpToHeading}
                  />
                ) : undefined
              }
              action={
                auth.role === "admin" && isPageLocked ? (
                  <button
                    type="button"
                    onClick={() => {
                      void updateMark(activePage.id, { is_locked: false });
                      setSyncMessage("Kunci halaman dibuka. Mode edit aktif.");
                    }}
                    title="Halaman sedang dikunci (Mode Baca). Klik untuk membuka kunci."
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[6px] border border-[var(--accent)]/40 bg-[var(--accent)]/10 px-2.5 text-xs font-medium text-[var(--accent)] transition-colors hover:bg-[var(--accent)]/20"
                  >
                    <Lock className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>Terkunci</span>
                  </button>
                ) : effectiveRole === "admin" ? (
                  activePageIsFolder ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setMaterialModal({
                            mode: "create",
                            kind: "folder",
                            parentId: activePage.id,
                            isPublished: activePage.is_published,
                          })
                        }
                        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
                      >
                        <FolderPlus className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
                        <span>New Folder</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setMaterialModal({
                            mode: "create",
                            kind: "file",
                            parentId: activePage.id,
                            isPublished: activePage.is_published,
                          })
                        }
                        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
                      >
                        <Plus className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
                        <span>New File</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setSectionModal({ mode: "create" })}
                        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
                      >
                        <ListPlus className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
                        <span>New Section</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setFolderBatchModalOpen(true)}
                        className="inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-[6px] border border-[var(--accent)]/35 bg-[var(--accent)]/10 px-2.5 text-xs font-medium text-[var(--accent)] transition-colors hover:border-[var(--accent)]/60 hover:bg-[var(--accent)]/15"
                      >
                        <Sparkles className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                        <span>Tempel Struktur AI</span>
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setAiNotesModal({ open: true, afterBlockId: null })
                        }
                        className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[6px] border border-[var(--accent)]/35 bg-[var(--accent)]/10 px-2.5 text-xs font-medium text-[var(--accent)] transition-colors hover:border-[var(--accent)]/60 hover:bg-[var(--accent)]/15"
                      >
                        <Sparkles className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                        <span>Tempel Catatan AI</span>
                      </button>

                      <AddBlockMenuButton
                        onOpenAiNotes={() =>
                          setAiNotesModal({ open: true, afterBlockId: null })
                        }
                      />
                    </div>
                  )
                ) : undefined
              }
            />

            {activePageIsFolder ? (
              <FolderMaterialsList
                materials={activeFolderMaterials}
                sections={activeFolderSections}
                role={effectiveRole}
                pageMarks={pageMarks}
                onSelectPage={(id) => navigateToPage(id)}
                onSidePeek={setSidePeekPage}
                onEditMaterial={(mat) =>
                  setMaterialModal({ mode: "edit", page: mat })
                }
                onTogglePublish={(mat) => void handleTogglePublish(mat)}
                onMoveMaterial={(groupItems, idx, dir) =>
                  void handleReorderMaterial(groupItems, idx, dir)
                }
                onDeleteMaterial={(mat) => void handleMoveToTrash(mat)}
                onRenameSection={(sec) =>
                  setSectionModal({ mode: "edit", section: sec })
                }
                onMoveSection={(idx, dir) =>
                  void handleMoveFolderSection(idx, dir)
                }
                onDeleteSection={(sec) => void handleDeleteFolderSection(sec)}
              />
            ) : (
              <>
                <div className="mt-6">
                  {activePage.content_loaded === false ? (
                    failedContentPageId === activePage.id &&
                    loadingContentPageId !== activePage.id ? (
                      <div
                        role="alert"
                        className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 text-sm text-[var(--text-primary)]"
                      >
                        <span>Gagal memuat isi catatan. Periksa koneksi lalu coba lagi.</span>
                        <button
                          type="button"
                          onClick={() => void ensurePageContentLoaded(activePage.id)}
                          className="rounded-[6px] bg-[var(--accent)] px-3 py-1.5 text-xs font-medium text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
                        >
                          Coba Lagi
                        </button>
                      </div>
                    ) : (
                      <div
                        role="status"
                        aria-label="Memuat isi catatan"
                        className="space-y-3 py-4"
                      >
                        <div className="shanz-skeleton h-5 w-2/3 rounded-[6px]" />
                        <div className="shanz-skeleton h-4 w-full rounded-[6px]" />
                        <div className="shanz-skeleton h-4 w-5/6 rounded-[6px]" />
                        <div className="shanz-skeleton h-28 w-full rounded-[8px]" />
                      </div>
                    )
                  ) : (
                    <ChunkErrorBoundary>
                      <BlockEditor
                        key={`${activePage.id}:${editorRevision}`}
                        page={activePage}
                        allPages={contentPages}
                        role={effectiveRole}
                        fontClass={canvasFontClass}
                        textSizeClass={canvasTextSizeClass}
                        localHighlights={activeMark.local_highlights ?? []}
                        onSaveContent={handleSaveEditorContent}
                        onSaveHighlight={async (text) => {
                          const next = [
                            {
                              id: crypto.randomUUID(),
                              text,
                              created_at: new Date().toISOString(),
                            },
                            ...(activeMark.local_highlights ?? []),
                          ];
                          await updateMark(activePage.id, { local_highlights: next });
                        }}
                        onDeleteHighlight={async (id) => {
                          const next = (activeMark.local_highlights ?? []).filter(
                            (item) => item.id !== id
                          );
                          await updateMark(activePage.id, { local_highlights: next });
                        }}
                        onSelectPageById={(id) => {
                          const target = pagesById.get(id);
                          if (target && !target.deleted_at) {
                            setSidePeekPage(target);
                          } else {
                            navigateToPage(id);
                          }
                        }}
                        onRequestCreateSubpage={() =>
                          handleCreateMaterial(
                            activePage.parent_id ?? activePage.id,
                            activePage.is_published
                          )
                        }
                        onOpenAiPaste={(afterId) =>
                          setAiNotesModal({ open: true, afterBlockId: afterId ?? null })
                        }
                        onNotify={(msg) => setSyncMessage(msg)}
                      />
                    </ChunkErrorBoundary>
                  )}
                </div>

                <SiblingPageNav
                  prevPage={siblingNav.prev}
                  nextPage={siblingNav.next}
                  onSelectPage={(id) => navigateToPage(id)}
                />
              </>
            )}
          </article>
        ) : pinGate ? (
          <PinUnlockGate
            rootTitle={pinGate.lockedRoot.title}
            rootIcon={pinGate.lockedRoot.icon}
            isFolder={pinGate.lockedRoot.isFolder}
            onVerify={handleVerifyPinGate}
            onGoHome={() => {
              setPinGate(null);
              syncUrlQuery(null);
              navigateToHome();
            }}
          />
        ) : (
          <HomeDirectoryView
            role={isOffline ? "guest" : auth.role}
            activeTab={homeTab}
            loading={status === "loading"}
            folders={rootFolders}
            pageMarks={pageMarks}
            onChangeTab={setHomeTab}
            onSelectPage={navigateToPage}
            onSidePeek={setSidePeekPage}
            onCreateFolder={(title, isPublished) =>
              void handleCreateFolderInline(title, isPublished)
            }
            onReorderFolder={(group, idx, dir) =>
              void handleReorderFolder(group, idx, dir)
            }
            onOpenIconPicker={setIconPickerPage}
            onTogglePublish={(folder) => void handleTogglePublish(folder)}
            onMoveToTrash={(folder) => void handleMoveToTrash(folder)}
          />
        )}
      </main>

      <WorkspaceModals
        role={auth.role}
        effectiveRole={effectiveRole}
        isOffline={isOffline}
        pages={pages}
        contentPages={contentPages}
        trashedPages={trashedPages}
        activePage={activePage}
        activePageIsFolder={activePageIsFolder}
        sidePeekPage={sidePeekPage}
        sidePeekChildPages={sidePeekChildPages}
        trashModalOpen={trashModalOpen}
        storageUsageModalOpen={storageUsageModalOpen}
        loginModalOpen={loginModalOpen}
        commandOpen={commandOpen}
        materialModal={materialModal}
        modalParentSections={modalParentSections}
        sectionModal={sectionModal}
        iconPickerPage={iconPickerPage}
        aiNotesModal={aiNotesModal}
        folderBatchModalOpen={folderBatchModalOpen}
        versionHistoryOpen={versionHistoryOpen}
        toolsModalOpen={toolsModalOpen}
        transferProgress={transferProgress}
        syncMessage={syncMessage}
        onDismissSyncMessage={() => setSyncMessage(null)}
        onNavigatePage={navigateToPage}
        onSetSidePeekPage={setSidePeekPage}
        onCloseTrash={() => setTrashModalOpen(false)}
        onRestoreFromTrash={(page) => void handleRestoreFromTrash(page)}
        onDeletePermanent={(page) => void handleDeletePermanent(page)}
        onCloseStorageUsage={() => setStorageUsageModalOpen(false)}
        onHydratePage={ensurePageContentLoaded}
        onCloseLogin={() => setLoginModalOpen(false)}
        onAuthenticated={(nextAuth) => void handleAuthenticated(nextAuth)}
        onCloseCommand={() => setCommandOpen(false)}
        onCloseMaterialModal={() => setMaterialModal(null)}
        onSubmitMaterialModal={(title, icon, sectionId) => {
          if (!materialModal) return;
          if (materialModal.mode === "create") {
            handleCreateMaterial(
              materialModal.parentId,
              materialModal.isPublished,
              title,
              icon,
              materialModal.kind,
              sectionId
            );
          } else {
            const targetPage = materialModal.page;
            const currentSectionId = getItemGroupSectionId(targetPage);
            if (sectionId !== currentSectionId) {
              void (async () => {
                const hydrated =
                  targetPage.content_loaded === false
                    ? (await ensurePageContentLoaded(targetPage.id)) ?? targetPage
                    : targetPage;
                const nextBlocks = mergePageDocMeta(hydrated.blocks, {
                  group_section_id: sectionId,
                });
                await persistAdminPatch(
                  hydrated,
                  { title, icon, blocks: nextBlocks },
                  `"${title}" diperbarui.`
                );
              })();
            } else {
              void persistAdminPatch(
                targetPage,
                { title, icon },
                `"${title}" diperbarui.`
              );
            }
          }
        }}
        onCloseSectionModal={() => setSectionModal(null)}
        onSubmitSectionModal={(title) => {
          if (!sectionModal) return;
          if (sectionModal.mode === "create") {
            void handleCreateFolderSection(title);
          } else {
            void handleRenameFolderSection(sectionModal.section, title);
          }
        }}
        onCloseIconPicker={() => setIconPickerPage(null)}
        onSelectIcon={(page, icon) => {
          void persistAdminPatch(page, { icon }, `Ikon "${page.title}" diperbarui.`);
        }}
        onCloseAiNotes={() => setAiNotesModal({ open: false, afterBlockId: null })}
        onBeforeInsertAiNotes={() =>
          handleSavePreAiSnapshot("ai-notes", "Sebelum Tempel Catatan AI")
        }
        onCloseFolderBatch={() => setFolderBatchModalOpen(false)}
        onApplyFolderBatch={handleApplyFolderBatch}
        onCloseVersionHistory={() => setVersionHistoryOpen(false)}
        onRestoreVersion={handleRestoreVersion}
        onCloseTools={() => setToolsModalOpen(false)}
      />

      {showScrollTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          aria-label="Kembali ke atas halaman"
          title="Kembali ke atas"
          className="print-hidden fixed bottom-5 right-4 z-30 flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 text-[var(--text-primary)] shadow-lg backdrop-blur-md transition-all duration-200 hover:border-[var(--accent)] hover:bg-[var(--bg-hover)] hover:text-[var(--accent)] active:scale-95 sm:bottom-6 sm:right-6"
        >
          <ArrowUp className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
        </button>
      )}

      <input
        ref={contextJsonInputRef}
        id="cloudnote-context-json-import"
        name="cloudnote-context-json-import"
        type="file"
        accept=".json,application/json"
        aria-label="Impor file JSON CLOUDNOTE"
        className="hidden"
        onChange={(e) => void handleContextJsonFileSelected(e)}
      />
    </div>
  );
}
