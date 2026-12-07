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
import { signOutAdmin, type AuthState } from "@/lib/auth";
import {
  getFolderContentSections,
  getItemGroupSectionId,
  getPageVisibility,
  isPageAccessibleToRole,
  mergePageDocMeta,
} from "@/lib/pageHierarchy";
import {
  getAllPageMarks,
  getCachedPages,
  getDevicePreference,
} from "@/lib/storage/dexie";
import { loadOfflinePagesSnapshot } from "@/lib/storage/offlineCache";
import { isSupabaseConfigured } from "@/lib/storage/supabase";
import {
  copyPageShareLink,
  exportPageMarkdownFile,
  exportPageMikrotikRscFile,
} from "@/lib/workspaceExports";
import { syncUrlQuery, useCloudSync } from "@/hooks/useCloudSync";
import { useContextTransfer } from "@/hooks/useContextTransfer";
import { useWorkspaceActions } from "@/hooks/useWorkspaceActions";
import { useWorkspaceNavigation } from "@/hooks/useWorkspaceNavigation";
import type {
  AccessRole,
  PageFont,
  PageFontSize,
  ThemeMode,
  WorkspacePage,
} from "@/types/workspace";
import { ChunkErrorBoundary } from "@/components/ChunkErrorBoundary";
import { AddBlockMenuButton } from "@/components/editor/AddBlockMenuButton";
import { MobileTocButton } from "@/components/editor/HeadingMinibar";
import {
  FolderMaterialsList,
  SiblingPageNav,
} from "@/components/FolderMaterialsList";
import { HomeDirectoryView, type HomeTab } from "@/components/HomeDirectoryView";
import { PageIcon } from "@/components/PageIcon";
import { PageProperties } from "@/components/PageProperties";
import { VisibilitySelector } from "@/components/VisibilitySelector";
import { WorkspaceHeader } from "@/components/WorkspaceHeader";
import {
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

const noop = () => {};

interface AdminWorkspaceShellProps {
  initialAuth: AuthState;
  initialPages?: WorkspacePage[];
  onSignedOut: (notice?: string) => void;
}

export function AdminWorkspaceShell({
  initialAuth,
  initialPages,
  onSignedOut,
}: AdminWorkspaceShellProps) {
  const [auth, setAuth] = useState<AuthState>(initialAuth);
  const [homeTab, setHomeTab] = useState<HomeTab>("public");
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [iconPickerPage, setIconPickerPage] = useState<WorkspacePage | null>(
    null
  );
  const [materialModal, setMaterialModal] = useState<MaterialModalState>(null);
  const [sectionModal, setSectionModal] = useState<SectionModalState>(null);
  const [trashModalOpen, setTrashModalOpen] = useState(false);
  const [storageUsageModalOpen, setStorageUsageModalOpen] = useState(false);
  const [versionHistoryOpen, setVersionHistoryOpen] = useState(false);
  const [pklReportOpen, setPklReportOpen] = useState(false);
  const [backupModalOpen, setBackupModalOpen] = useState(false);
  const [isShareReadOnly, setIsShareReadOnly] = useState(false);
  const [editorRevision, setEditorRevision] = useState(0);
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [aiNotesModal, setAiNotesModal] = useState<{
    open: boolean;
    afterBlockId: string | null;
  }>({ open: false, afterBlockId: null });
  const [folderBatchModalOpen, setFolderBatchModalOpen] = useState(false);

  const pinUnlockedIdsRef = useRef<Set<string>>(new Set());
  const contextJsonInputRef = useRef<HTMLInputElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const focusTitleOnIdRef = useRef<string | null>(null);
  const saveStateResetRef = useRef<() => void>(noop);
  const resetSaveState = useCallback(() => saveStateResetRef.current(), []);
  const supabaseReady = isSupabaseConfigured();

  const nav = useWorkspaceNavigation({
    initialPages,
    role: auth.role,
    pinUnlockedIdsRef,
    onResetSaveState: resetSaveState,
  });

  const {
    theme,
    applyTheme,
    handleToggleTheme,
    pages,
    setPages,
    pagesRef,
    authRoleRef,
    activePageId,
    setActivePageId,
    setNavHistory,
    pageMarks,
    setPageMarks,
    sidePeekPage,
    setSidePeekPage,
    focusMode,
    setFocusMode,
    showScrollTop,
    readingBarRef,
    commandOpen,
    setCommandOpen,
    toolsModalOpen,
    setToolsModalOpen,
    syncMessage,
    setSyncMessage,
    errorMessage,
    setErrorMessage,
    pagesById,
    contentPages,
    trashedPages,
    rootFolders,
    activePage,
    activePageIsFolder,
    activeAncestors,
    activeFolderSections,
    activeFolderMaterials,
    activePageHeadings,
    siblingNav,
    activeMark,
    sidePeekChildPages,
    canvasFontClass,
    canvasWidthClass,
    canvasTextSizeClass,
    canGoForward,
    navigateToTarget,
    navigateToPage,
    navigateToHome,
    handleHistoryBack,
    handleHistoryForward,
    handleJumpToHeading,
    updateMark,
    handleResetLocalMarks,
  } = nav;

  const {
    status,
    setStatus,
    setSaveState,
    saveState,
    isOffline,
    syncing,
    pendingMediaCount,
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
    onMissingSlug: () => syncUrlQuery(null),
    onAuthExpired: () => {
      onSignedOut("Sesi Admin berakhir. Kembali ke Mode Baca.");
    },
  });

  saveStateResetRef.current = () =>
    setSaveState((prev) => (prev === "saved" ? "idle" : prev));

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    setIsShareReadOnly(
      params.get("share") === "1" || params.get("view") === "readonly"
    );
  }, []);

  useEffect(() => {
    let active = true;

    async function bootstrapAdmin() {
      const [savedTheme, marks] = await Promise.all([
        getDevicePreference("theme"),
        getAllPageMarks(),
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

      const dexieCached = await getCachedPages(true);
      const cached =
        dexieCached.length > 0 ? dexieCached : loadOfflinePagesSnapshot(true);

      if (active && cached.length > 0) {
        const cachedById = new Map(cached.map((item) => [item.id, item]));
        const accessible = cached.filter((item) =>
          isPageAccessibleToRole(item, cachedById, "admin")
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
          if (urlSlug && !navigator.onLine) syncUrlQuery(null);
          setStatus("ready");
        }
      }

      await syncFromSupabase(true, false);
    }

    void bootstrapAdmin();
    return () => {
      active = false;
    };
  }, [applyTheme, setActivePageId, setPageMarks, setPages, setStatus, syncFromSupabase]);

  useEffect(() => {
    if (
      activePage &&
      !activePageIsFolder &&
      activePage.content_loaded === false
    ) {
      void ensurePageContentLoaded(activePage.id);
    }
  }, [activePage, activePageIsFolder, ensurePageContentLoaded]);

  useEffect(() => {
    if (sidePeekPage && sidePeekPage.content_loaded === false) {
      void ensurePageContentLoaded(sidePeekPage.id);
    }
  }, [sidePeekPage, ensurePageContentLoaded]);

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

  const isPageLocked = Boolean(activeMark?.is_locked);
  const effectiveRole: AccessRole =
    auth.role === "admin" && !isPageLocked && !isOffline && !isShareReadOnly
      ? "admin"
      : "guest";

  const actions = useWorkspaceActions({
    role: auth.role,
    supabaseReady,
    isOffline,
    activePage,
    activePageId,
    activePageIsFolder,
    pagesRef,
    focusTitleOnIdRef,
    setPages,
    setSidePeekPage,
    setSyncMessage,
    setErrorMessage,
    setEditorRevision,
    navigateToPage,
    navigateToTarget,
    navigateToHome,
    ensurePageContentLoaded,
    scheduleCloudSync,
  });

  const transfer = useContextTransfer({
    role: auth.role,
    supabaseReady,
    isOffline,
    homeTab,
    activePage,
    activePageIsFolder,
    pagesRef,
    setPages,
    setPageMarks,
    setSyncMessage,
    setErrorMessage,
    setEditorRevision,
    applyTheme,
    ensurePageContentLoaded,
    persistAdminPatch: actions.persistAdminPatch,
  });

  async function handleLogout() {
    await flushPendingCloudSync();
    authRoleRef.current = "guest";
    await signOutAdmin();
    onSignedOut("Keluar dari Mode Admin. Kembali ke Mode Baca.");
  }

  async function handleCopyLink(page: WorkspacePage) {
    try {
      if (await copyPageShareLink(page, true)) {
        setSyncMessage("Tautan mode baca disalin ke clipboard.");
      }
    } catch {
      setErrorMessage("Gagal menyalin tautan.");
    }
  }

  async function handleExportMikrotikRsc(page: WorkspacePage) {
    const source =
      page.content_loaded === false
        ? (await ensurePageContentLoaded(page.id)) ?? page
        : page;
    exportPageMikrotikRscFile(source);
    setSyncMessage(`Script RouterOS "${source.slug}.rsc" berhasil diekspor.`);
  }

  const handleSaveHighlight = useCallback(
    async (text: string) => {
      if (!activePage || !activeMark) return;
      const next = [
        {
          id: crypto.randomUUID(),
          text,
          created_at: new Date().toISOString(),
        },
        ...(activeMark.local_highlights ?? []),
      ];
      await updateMark(activePage.id, { local_highlights: next });
    },
    [activePage, activeMark, updateMark]
  );

  const handleDeleteHighlight = useCallback(
    async (id: string) => {
      if (!activePage || !activeMark) return;
      const next = (activeMark.local_highlights ?? []).filter(
        (item) => item.id !== id
      );
      await updateMark(activePage.id, { local_highlights: next });
    },
    [activePage, activeMark, updateMark]
  );

  const handleSelectPageById = useCallback(
    (id: string) => {
      const target = pagesById.get(id);
      if (target && !target.deleted_at) {
        setSidePeekPage(target);
      } else {
        navigateToPage(id);
      }
    },
    [pagesById, setSidePeekPage, navigateToPage]
  );

  const handleRequestCreateSubpage = useCallback(() => {
    if (!activePage) return;
    actions.handleCreateMaterial(
      activePage.parent_id ?? activePage.id,
      activePage.is_published
    );
  }, [activePage, actions]);

  const handleOpenAiPaste = useCallback((afterId?: string | null) => {
    setAiNotesModal({ open: true, afterBlockId: afterId ?? null });
  }, []);

  const handleNotify = useCallback(
    (msg: string) => setSyncMessage(msg),
    [setSyncMessage]
  );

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
        pendingMediaCount={pendingMediaCount}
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
        onTogglePublish={(page) => void actions.handleTogglePublish(page)}
        onOpenCommand={() => setCommandOpen(true)}
        onOpenTools={() => setToolsModalOpen(true)}
        onOpenTrash={() => setTrashModalOpen(true)}
        onUpdateMark={(id, patch) => void updateMark(id, patch)}
        onSyncNow={() => void syncFromSupabase(true)}
        onToggleTheme={() => void handleToggleTheme()}
        onOpenLogin={() => setLoginModalOpen(true)}
        onLogout={() => void handleLogout()}
        hasPinSession={false}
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
            void updateMark(activePage.id, {
              full_width: !activeMark.full_width,
            });
          }
        }}
        onToggleFocusMode={() => setFocusMode((prev) => !prev)}
        onTogglePin={
          activePage && activeMark
            ? () =>
                void updateMark(activePage.id, {
                  is_pinned: !activeMark.is_pinned,
                })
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
        onCopyLink={activePage ? () => void handleCopyLink(activePage) : undefined}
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
                  exportPageMarkdownFile(source);
                  setSyncMessage(`"${source.title}" diekspor ke Markdown.`);
                })();
              }
            : undefined
        }
        onExportContextJson={() => void transfer.handleExportContextJson()}
        onImportContextJson={() => contextJsonInputRef.current?.click()}
        onPrintPage={activePage ? () => window.print() : undefined}
        onOpenVersionHistory={
          activePage && !activePageIsFolder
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
                void actions
                  .handleSavePreAiSnapshot(
                    "bulk-replace",
                    "Sebelum menyisipkan Template Uji Semua Blok"
                  )
                  .then(() => {
                    window.dispatchEvent(
                      new CustomEvent("shanz:insert-showcase-blocks")
                    );
                  });
              }
            : undefined
        }
        onClearAllBlocks={
          activePage && !activePageIsFolder && !isPageLocked
            ? () => {
                void actions
                  .handleSavePreAiSnapshot(
                    "bulk-replace",
                    "Sebelum menghapus seluruh blok di halaman"
                  )
                  .then(() => {
                    window.dispatchEvent(
                      new CustomEvent("shanz:clear-editor-blocks")
                    );
                  });
              }
            : undefined
        }
        onDuplicatePage={
          activePage ? () => void actions.handleDuplicatePage(activePage) : undefined
        }
        onMoveToTrash={
          activePage ? () => void actions.handleMoveToTrash(activePage) : undefined
        }
        onOpenStorageUsage={() => setStorageUsageModalOpen(true)}
        onOpenPklReport={() => setPklReportOpen(true)}
        onOpenBackup={() => setBackupModalOpen(true)}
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
                    actions.handleTitleChange(activePage, event.target.value)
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
                      actions.handleChangeVisibility(activePage, mode, opts)
                    }
                  />
                ) : undefined
              }
              onCopyShareLink={() => void handleCopyLink(activePage)}
              extra={
                activePageHeadings.length > 0 ? (
                  <MobileTocButton
                    headings={activePageHeadings}
                    onJumpToHeading={handleJumpToHeading}
                  />
                ) : undefined
              }
              action={
                isPageLocked ? (
                  <button
                    type="button"
                    onClick={() => {
                      void updateMark(activePage.id, { is_locked: false });
                      setSyncMessage("Kunci halaman dibuka. Mode edit aktif.");
                    }}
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
                        onClick={() => handleOpenAiPaste(null)}
                        className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[6px] border border-[var(--accent)]/35 bg-[var(--accent)]/10 px-2.5 text-xs font-medium text-[var(--accent)] transition-colors hover:border-[var(--accent)]/60 hover:bg-[var(--accent)]/15"
                      >
                        <Sparkles className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                        <span>Tempel Catatan AI</span>
                      </button>
                      <AddBlockMenuButton onOpenAiNotes={() => handleOpenAiPaste(null)} />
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
                onTogglePublish={(mat) => void actions.handleTogglePublish(mat)}
                onMoveMaterial={(groupItems, idx, dir) =>
                  void actions.handleReorderMaterial(groupItems, idx, dir)
                }
                onDeleteMaterial={(mat) => void actions.handleMoveToTrash(mat)}
                onRenameSection={(sec) =>
                  setSectionModal({ mode: "edit", section: sec })
                }
                onMoveSection={(idx, dir) =>
                  void actions.handleMoveFolderSection(idx, dir)
                }
                onDeleteSection={(sec) =>
                  void actions.handleDeleteFolderSection(sec)
                }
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
                        onSaveContent={actions.handleSaveEditorContent}
                        onSaveHighlight={handleSaveHighlight}
                        onDeleteHighlight={handleDeleteHighlight}
                        onSelectPageById={handleSelectPageById}
                        onRequestCreateSubpage={handleRequestCreateSubpage}
                        onOpenAiPaste={handleOpenAiPaste}
                        onNotify={handleNotify}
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
              void actions.handleCreateFolderInline(title, isPublished)
            }
            onReorderFolder={(group, idx, dir) =>
              void actions.handleReorderFolder(group, idx, dir)
            }
            onOpenIconPicker={setIconPickerPage}
            onTogglePublish={(folder) => void actions.handleTogglePublish(folder)}
            onMoveToTrash={(folder) => void actions.handleMoveToTrash(folder)}
            onOpenBackup={() => setBackupModalOpen(true)}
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
        pklReportOpen={pklReportOpen}
        backupModalOpen={backupModalOpen}
        transferProgress={transfer.transferProgress}
        syncMessage={syncMessage}
        onDismissSyncMessage={() => setSyncMessage(null)}
        onNavigatePage={navigateToPage}
        onSetSidePeekPage={setSidePeekPage}
        onCloseTrash={() => setTrashModalOpen(false)}
        onRestoreFromTrash={(page) => void actions.handleRestoreFromTrash(page)}
        onDeletePermanent={(page) => void actions.handleDeletePermanent(page)}
        onCloseStorageUsage={() => setStorageUsageModalOpen(false)}
        onHydratePage={ensurePageContentLoaded}
        onCloseLogin={() => setLoginModalOpen(false)}
        onAuthenticated={(nextAuth) => {
          setAuth(nextAuth);
          setSyncMessage("Berhasil masuk sebagai Admin.");
          void syncFromSupabase(true);
        }}
        onCloseCommand={() => setCommandOpen(false)}
        onCloseMaterialModal={() => setMaterialModal(null)}
        onSubmitMaterialModal={(title, icon, sectionId) => {
          if (!materialModal) return;
          if (materialModal.mode === "create") {
            actions.handleCreateMaterial(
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
                await actions.persistAdminPatch(
                  hydrated,
                  { title, icon, blocks: nextBlocks },
                  `"${title}" diperbarui.`
                );
              })();
            } else {
              void actions.persistAdminPatch(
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
            void actions.handleCreateFolderSection(title);
          } else {
            void actions.handleRenameFolderSection(sectionModal.section, title);
          }
        }}
        onCloseIconPicker={() => setIconPickerPage(null)}
        onSelectIcon={(page, icon) => {
          void actions.persistAdminPatch(
            page,
            { icon },
            `Ikon "${page.title}" diperbarui.`
          );
        }}
        onCloseAiNotes={() => setAiNotesModal({ open: false, afterBlockId: null })}
        onBeforeInsertAiNotes={() =>
          actions.handleSavePreAiSnapshot("ai-notes", "Sebelum Tempel Catatan AI")
        }
        onCloseFolderBatch={() => setFolderBatchModalOpen(false)}
        onApplyFolderBatch={transfer.handleApplyFolderBatch}
        onCloseVersionHistory={() => setVersionHistoryOpen(false)}
        onRestoreVersion={actions.handleRestoreVersion}
        onCloseTools={() => setToolsModalOpen(false)}
        onClosePklReport={() => setPklReportOpen(false)}
        onCloseBackupModal={() => setBackupModalOpen(false)}
        onRestoreBackupPages={transfer.handleRestoreBackupPages}
        onNotify={handleNotify}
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
        onChange={(e) => void transfer.handleContextJsonFileSelected(e)}
      />
    </div>
  );
}
