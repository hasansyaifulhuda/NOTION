"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, ArrowUp } from "lucide-react";
import type { AuthState } from "@/lib/auth";
import { isPageAccessibleToRole } from "@/lib/pageHierarchy";
import { getAllPageMarks, getDevicePreference } from "@/lib/storage/dexie";
import { loadOfflinePagesSnapshot } from "@/lib/storage/offlineCache";
import {
  checkRemotePinPageAccess,
  clearRemotePinUnlockSession,
  isSupabaseConfigured,
  verifyRemotePinUnlock,
  type PinLookupResult,
} from "@/lib/storage/supabase";
import {
  copyPageShareLink,
  exportPageMarkdownFile,
  exportPageMikrotikRscFile,
} from "@/lib/workspaceExports";
import { syncUrlQuery, useCloudSync } from "@/hooks/useCloudSync";
import { useWorkspaceNavigation } from "@/hooks/useWorkspaceNavigation";
import type { PageFont, PageFontSize, ThemeMode, WorkspacePage } from "@/types/workspace";
import { ChunkErrorBoundary } from "@/components/ChunkErrorBoundary";
import { MobileTocButton } from "@/components/editor/HeadingMinibar";
import { HomeDirectoryView } from "@/components/HomeDirectoryView";
import { PageIcon } from "@/components/PageIcon";
import { PageProperties } from "@/components/PageProperties";
import { WorkspaceHeader } from "@/components/WorkspaceHeader";
import { PublicModalsLazy } from "@/components/workspace/PublicModalsLazy";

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

const FolderMaterialsList = dynamic(
  () =>
    import("@/components/FolderMaterialsList").then(
      (m) => m.FolderMaterialsList
    ),
  { ssr: false }
);

const SiblingPageNav = dynamic(
  () =>
    import("@/components/FolderMaterialsList").then((m) => m.SiblingPageNav),
  { ssr: false }
);

const PinUnlockGate = dynamic(
  () => import("@/components/PinUnlockGate").then((m) => m.PinUnlockGate),
  { ssr: false }
);

const noop = () => {};
const noopSaveContent = () => {};

interface PublicReaderShellProps {
  initialPublicPages?: WorkspacePage[];
  initialActivePageId?: string | null;
  onAdminAuthenticated: (nextAuth: AuthState) => void;
}

export function PublicReaderShell({
  initialPublicPages,
  initialActivePageId = null,
  onAdminAuthenticated,
}: PublicReaderShellProps) {
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [pinUnlockedIds, setPinUnlockedIds] = useState<Set<string>>(
    () => new Set()
  );
  const pinUnlockedIdsRef = useRef<Set<string>>(pinUnlockedIds);
  pinUnlockedIdsRef.current = pinUnlockedIds;
  const [pinGate, setPinGate] = useState<{
    slug: string;
    targetPageId?: string;
    lockedRoot: NonNullable<PinLookupResult["lockedRoot"]>;
  } | null>(null);

  const supabaseReady = isSupabaseConfigured();
  const clearPinGate = useCallback(() => setPinGate(null), []);
  const saveStateResetRef = useRef<() => void>(noop);
  const resetSaveState = useCallback(() => saveStateResetRef.current(), []);

  const nav = useWorkspaceNavigation({
    initialPages: initialPublicPages,
    initialActivePageId,
    role: "guest",
    pinUnlockedIdsRef,
    onClearPinGate: clearPinGate,
    onResetSaveState: resetSaveState,
  });

  const {
    theme,
    applyTheme,
    handleToggleTheme,
    setPages,
    pagesRef,
    authRoleRef,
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
    navigateToPage,
    navigateToHome,
    handleHistoryBack,
    handleHistoryForward,
    handleJumpToHeading,
    updateMark,
    handleResetLocalMarks,
  } = nav;

  const handleMissingSlug = useCallback(
    async (slug: string) => {
      if (!supabaseReady) {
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
    },
    [supabaseReady, setErrorMessage, setPages, setActivePageId, setNavHistory]
  );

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
    onAuthExpired: noop,
  });

  saveStateResetRef.current = () =>
    setSaveState((prev) => (prev === "saved" ? "idle" : prev));

  useEffect(() => {
    let active = true;

    async function bootstrapGuest() {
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

      const { getCachedPages } = await import("@/lib/storage/dexie");
      const dexieCached = await getCachedPages(false);
      const cached =
        dexieCached.length > 0
          ? dexieCached
          : loadOfflinePagesSnapshot(false);

      const urlSlug =
        typeof window !== "undefined"
          ? new URLSearchParams(window.location.search).get("page")
          : null;

      if (active && cached.length > 0 && !initialActivePageId) {
        const cachedById = new Map(cached.map((item) => [item.id, item]));
        const accessible = cached.filter((item) =>
          isPageAccessibleToRole(item, cachedById, "guest")
        );
        setPages(cached);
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
      } else if (active && (initialPublicPages?.length ?? 0) > 0) {
        const seeded = initialPublicPages!;
        const seededById = new Map(seeded.map((item) => [item.id, item]));
        const matched = initialActivePageId
          ? seeded.find((item) => item.id === initialActivePageId)
          : urlSlug
            ? seeded.find(
                (item) =>
                  item.slug === urlSlug &&
                  isPageAccessibleToRole(item, seededById, "guest")
              )
            : null;
        if (matched) {
          setActivePageId(matched.id);
          setStatus("ready");
        } else if (!urlSlug) {
          setStatus("ready");
        }
      }

      if (!initialActivePageId) {
        await syncFromSupabase(false, true);
      } else {
        setStatus("ready");
      }
    }

    void bootstrapGuest();
    return () => {
      active = false;
    };
  }, [
    applyTheme,
    initialActivePageId,
    initialPublicPages,
    setActivePageId,
    setPageMarks,
    setPages,
    setStatus,
    syncFromSupabase,
  ]);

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

  const handleVerifyPinGate = useCallback(
    async (pin: string) => {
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
    },
    [pinGate, setActivePageId, setNavHistory, setPages, setSyncMessage]
  );

  const handleExitPinSession = useCallback(async () => {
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
        isPageAccessibleToRole(item, byId, "guest")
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
  }, [setActivePageId, setNavHistory, setPages, setSidePeekPage, pagesRef]);

  const handleCopyLink = useCallback(
    async (page: WorkspacePage) => {
      try {
        if (await copyPageShareLink(page, true)) {
          setSyncMessage("Tautan mode baca disalin ke clipboard.");
        }
      } catch {
        setErrorMessage("Gagal menyalin tautan.");
      }
    },
    [setSyncMessage, setErrorMessage]
  );

  const handleExportRsc = useCallback(
    async (page: WorkspacePage) => {
      const source =
        page.content_loaded === false
          ? (await ensurePageContentLoaded(page.id)) ?? page
          : page;
      exportPageMikrotikRscFile(source);
      setSyncMessage(`Script RouterOS "${source.slug}.rsc" berhasil diekspor.`);
    },
    [ensurePageContentLoaded, setSyncMessage]
  );

  const handleExportMd = useCallback(
    async (page: WorkspacePage) => {
      const source =
        page.content_loaded === false
          ? (await ensurePageContentLoaded(page.id)) ?? page
          : page;
      exportPageMarkdownFile(source);
      setSyncMessage(`"${source.title}" diekspor ke Markdown.`);
    },
    [ensurePageContentLoaded, setSyncMessage]
  );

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
        role="guest"
        theme={theme}
        focusMode={focusMode}
        isOffline={isOffline}
        syncing={syncing}
        saveState={saveState}
        activePage={activePage}
        activePageIsFolder={activePageIsFolder}
        activeAncestors={activeAncestors}
        activeMark={activeMark}
        isPageLocked={false}
        canGoForward={canGoForward}
        trashCount={0}
        supabaseReady={supabaseReady}
        onExitFocusMode={() => setFocusMode(false)}
        onNavigateHome={navigateToHome}
        onNavigatePage={navigateToPage}
        onHistoryBack={handleHistoryBack}
        onHistoryForward={handleHistoryForward}
        onRetryFailedCloudSaves={noop}
        onTogglePublish={noop}
        onOpenCommand={() => setCommandOpen(true)}
        onOpenTools={() => setToolsModalOpen(true)}
        onOpenTrash={noop}
        onUpdateMark={(id, patch) => void updateMark(id, patch)}
        onSyncNow={() => void syncFromSupabase(false)}
        onToggleTheme={() => void handleToggleTheme()}
        onOpenLogin={() => setLoginModalOpen(true)}
        onLogout={noop}
        hasPinSession={pinUnlockedIds.size > 0}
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
        onCopyLink={
          activePage ? () => void handleCopyLink(activePage) : undefined
        }
        onExportMikrotikRsc={
          activePage ? () => void handleExportRsc(activePage) : undefined
        }
        onExportMarkdown={
          activePage ? () => void handleExportMd(activePage) : undefined
        }
        onExportContextJson={noop}
        onPrintPage={activePage ? () => window.print() : undefined}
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
              <span className="flex h-12 w-12 items-center justify-center rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 text-[var(--accent)]">
                <PageIcon
                  icon={activePage.icon}
                  fallback={activePageIsFolder ? "folder" : "file"}
                  className="h-6 w-6"
                />
              </span>
              <h1 className="min-w-0 whitespace-normal break-words font-editorial text-xl font-semibold leading-snug text-[var(--text-primary)] sm:text-3xl">
                {activePage.title}
              </h1>
            </div>

            <PageProperties
              updatedAt={activePage.updated_at}
              onCopyShareLink={() => void handleCopyLink(activePage)}
              extra={
                activePageHeadings.length > 0 ? (
                  <MobileTocButton
                    headings={activePageHeadings}
                    onJumpToHeading={handleJumpToHeading}
                  />
                ) : undefined
              }
            />

            {activePageIsFolder ? (
              <FolderMaterialsList
                materials={activeFolderMaterials}
                sections={activeFolderSections}
                role="guest"
                pageMarks={pageMarks}
                onSelectPage={(id) => navigateToPage(id)}
                onSidePeek={setSidePeekPage}
                onEditMaterial={noop}
                onMoveMaterial={noop}
                onDeleteMaterial={noop}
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
                        key={activePage.id}
                        page={activePage}
                        allPages={contentPages}
                        role="guest"
                        fontClass={canvasFontClass}
                        textSizeClass={canvasTextSizeClass}
                        localHighlights={activeMark.local_highlights ?? []}
                        onSaveContent={noopSaveContent}
                        onSaveHighlight={handleSaveHighlight}
                        onDeleteHighlight={handleDeleteHighlight}
                        onSelectPageById={handleSelectPageById}
                        onRequestCreateSubpage={noop}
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
            role="guest"
            activeTab="public"
            loading={status === "loading" && rootFolders.length === 0}
            folders={rootFolders}
            pageMarks={pageMarks}
            onChangeTab={noop}
            onSelectPage={navigateToPage}
            onSidePeek={setSidePeekPage}
            onCreateFolder={noop}
            onReorderFolder={noop}
            onOpenIconPicker={noop}
            onTogglePublish={noop}
            onMoveToTrash={noop}
          />
        )}
      </main>

      <PublicModalsLazy
        contentPages={contentPages}
        sidePeekPage={sidePeekPage}
        sidePeekChildPages={sidePeekChildPages}
        loginModalOpen={loginModalOpen}
        commandOpen={commandOpen}
        toolsModalOpen={toolsModalOpen}
        syncMessage={syncMessage}
        onDismissSyncMessage={() => setSyncMessage(null)}
        onNavigatePage={navigateToPage}
        onSetSidePeekPage={setSidePeekPage}
        onCloseLogin={() => setLoginModalOpen(false)}
        onAuthenticated={onAdminAuthenticated}
        onCloseCommand={() => setCommandOpen(false)}
        onCloseTools={() => setToolsModalOpen(false)}
      />

      {showScrollTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          aria-label="Kembali ke atas"
          title="Kembali ke atas"
          className="print-hidden fixed bottom-6 right-5 z-30 flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-elevated)]/95 text-[var(--text-secondary)] shadow-sm backdrop-blur-sm transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)] sm:bottom-7 sm:right-7"
        >
          <ArrowUp className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
