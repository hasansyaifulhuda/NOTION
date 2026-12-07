"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { parseBlocksFromPage } from "@/lib/markdownSerializer";
import {
  getAncestorChain,
  getFolderContentSections,
  getItemGroupSectionId,
  isFolderPage,
  isLegacyMainSection,
  isPageAccessibleToRole,
  isSectionPage,
} from "@/lib/pageHierarchy";
import {
  createDefaultPageMark,
  resetAllDeviceMarks,
  setDevicePreference,
  upsertPageMark,
} from "@/lib/storage/dexie";
import { syncUrlQuery } from "@/hooks/useCloudSync";
import type { TocHeading } from "@/components/editor/HeadingMinibar";
import type {
  AccessRole,
  PageFontSize,
  PageMark,
  ThemeMode,
  WorkspacePage,
} from "@/types/workspace";

interface UseWorkspaceNavigationOptions {
  initialPages?: WorkspacePage[];
  initialActivePageId?: string | null;
  role: AccessRole;
  pinUnlockedIdsRef: React.MutableRefObject<Set<string>>;
  onClearPinGate?: () => void;
  onResetSaveState?: () => void;
}

export function useWorkspaceNavigation({
  initialPages,
  initialActivePageId = null,
  role,
  pinUnlockedIdsRef,
  onClearPinGate,
  onResetSaveState,
}: UseWorkspaceNavigationOptions) {
  const [theme, setTheme] = useState<ThemeMode>("dark");
  const [pages, setPages] = useState<WorkspacePage[]>(() => initialPages ?? []);
  const [activePageId, setActivePageId] = useState<string | null>(
    initialActivePageId
  );
  const [navHistory, setNavHistory] = useState<{
    stack: Array<string | null>;
    index: number;
  }>({ stack: [initialActivePageId], index: 0 });
  const [pageMarks, setPageMarks] = useState<Record<string, PageMark>>({});
  const [sidePeekPage, setSidePeekPage] = useState<WorkspacePage | null>(null);
  const [focusMode, setFocusMode] = useState(false);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [toolsModalOpen, setToolsModalOpen] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const pagesRef = useRef<WorkspacePage[]>(pages);
  pagesRef.current = pages;
  const authRoleRef = useRef<AccessRole>(role);
  authRoleRef.current = role;
  const readingBarRef = useRef<HTMLDivElement>(null);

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

  const handleToggleTheme = useCallback(async () => {
    const nextTheme: ThemeMode = theme === "dark" ? "light" : "dark";
    applyTheme(nextTheme);
    await setDevicePreference("theme", nextTheme);
  }, [theme, applyTheme]);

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

      onClearPinGate?.();
      setActivePageId(safeTargetId);
      setSidePeekPage(null);
      onResetSaveState?.();

      if (historyMode === "push") {
        setNavHistory((prev) => {
          if (prev.stack[prev.index] === safeTargetId) return prev;
          const nextStack = [...prev.stack.slice(0, prev.index + 1), safeTargetId];
          return { stack: nextStack, index: nextStack.length - 1 };
        });
      }

      syncUrlQuery(allowedTarget?.slug ?? null);
    },
    [onClearPinGate, onResetSaveState, pinUnlockedIdsRef]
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
        (p) =>
          !p.deleted_at &&
          !isSectionPage(p) &&
          (isPageAccessibleToRole(p, pagesById, role) ||
            pinUnlockedIdsRef.current.has(p.id))
      ),
    [pages, pagesById, role, pinUnlockedIdsRef]
  );

  const trashedPages = useMemo(
    () =>
      pages
        .filter((p) => Boolean(p.deleted_at) && !isLegacyMainSection(p))
        .sort((a, b) => (b.deleted_at ?? "").localeCompare(a.deleted_at ?? "")),
    [pages]
  );

  const rootFolders = useMemo(
    () =>
      contentPages
        .filter((p) => p.parent_id === null)
        .sort(
          (a, b) =>
            a.position - b.position || a.created_at.localeCompare(b.created_at)
        ),
    [contentPages]
  );

  const activePage = useMemo(() => {
    if (!activePageId) return null;
    const found = pagesById.get(activePageId);
    if (!found || found.deleted_at || isSectionPage(found)) return null;
    if (
      !isPageAccessibleToRole(found, pagesById, role) &&
      !pinUnlockedIdsRef.current.has(found.id)
    ) {
      return null;
    }
    return found;
  }, [activePageId, pagesById, role, pinUnlockedIdsRef]);

  const activePageIsFolder = useMemo(
    () => (activePage ? isFolderPage(activePage) : false),
    [activePage]
  );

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

  const activeMark: PageMark | null = useMemo(() => {
    if (!activePage) return null;
    return pageMarks[activePage.id] ?? createDefaultPageMark(activePage.id);
  }, [activePage, pageMarks]);

  const sidePeekChildPages = useMemo(() => {
    if (!sidePeekPage || !isFolderPage(sidePeekPage)) return [];
    return contentPages
      .filter((item) => item.parent_id === sidePeekPage.id)
      .sort(
        (a, b) =>
          a.position - b.position || a.created_at.localeCompare(b.created_at)
      );
  }, [sidePeekPage, contentPages]);

  const activeFolderMaterials = useMemo(() => {
    if (!activePage || !activePageIsFolder) return [];
    return contentPages
      .filter((item) => item.parent_id === activePage.id)
      .sort(
        (a, b) =>
          a.position - b.position || a.created_at.localeCompare(b.created_at)
      );
  }, [activePage, activePageIsFolder, contentPages]);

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

  const updateMark = useCallback(
    async (pageId: string, patch: Partial<PageMark>) => {
      const next = await upsertPageMark(pageId, patch);
      setPageMarks((prev) => ({ ...prev, [pageId]: next }));
    },
    []
  );

  const handleResetLocalMarks = useCallback(async () => {
    await resetAllDeviceMarks();
    setPageMarks({});
    setSyncMessage("Penanda baca, pin, dan preferensi lokal perangkat ini direset.");
  }, []);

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

  const handleJumpToHeading = useCallback((headingIndex: number) => {
    const els = document.querySelectorAll("[data-heading-block]");
    els[headingIndex]?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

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

  return {
    theme,
    applyTheme,
    handleToggleTheme,
    pages,
    setPages,
    pagesRef,
    authRoleRef,
    activePageId,
    setActivePageId,
    navHistory,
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
  };
}
