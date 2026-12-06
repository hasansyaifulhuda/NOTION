"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getCurrentAuthState, GUEST_STATE, type AuthState } from "@/lib/auth";
import {
  collectSubtreeIds,
  getPageDepth,
  isLegacyMainSection,
  isPageAccessibleToRole,
} from "@/lib/blocks";
import { mergeRemotePageSummaries, upsertCachedPage } from "@/lib/storage/dexie";
import {
  loadOfflinePagesSnapshot,
  saveOfflinePagesSnapshot,
} from "@/lib/storage/offlineCache";
import {
  deleteRemotePagePermanently,
  fetchRemotePageContent,
  fetchRemotePageSummaries,
  isSupabaseConfigured,
  updateRemotePage,
} from "@/lib/storage/supabase";
import type { AccessRole, WorkspacePage } from "@/types/workspace";

export type LoadStatus = "loading" | "ready" | "error";
export type SaveState = "idle" | "saving" | "saved" | "error";
export type PageSyncPatch = Partial<
  Pick<WorkspacePage, "title" | "content_md" | "blocks" | "cover_url">
>;

const CLOUD_SYNC_DEBOUNCE_MS = 700;

export function syncUrlQuery(slug: string | null) {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  if (slug) {
    url.searchParams.set("page", slug);
  } else {
    url.searchParams.delete("page");
  }
  window.history.replaceState(null, "", url.toString());
}

interface UseCloudSyncOptions {
  pagesRef: React.MutableRefObject<WorkspacePage[]>;
  authRoleRef: React.MutableRefObject<AccessRole>;
  setPages: React.Dispatch<React.SetStateAction<WorkspacePage[]>>;
  setActivePageId: React.Dispatch<React.SetStateAction<string | null>>;
  setNavHistory: React.Dispatch<
    React.SetStateAction<{ stack: Array<string | null>; index: number }>
  >;
  setSidePeekPage: React.Dispatch<React.SetStateAction<WorkspacePage | null>>;
  setSyncMessage: React.Dispatch<React.SetStateAction<string | null>>;
  setErrorMessage: React.Dispatch<React.SetStateAction<string | null>>;
  onAuthExpired: (nextAuth: AuthState) => void;
  onMissingSlug?: (slug: string) => void | Promise<void>;
}

export function useCloudSync({
  pagesRef,
  authRoleRef,
  setPages,
  setActivePageId,
  setNavHistory,
  setSidePeekPage,
  setSyncMessage,
  setErrorMessage,
  onAuthExpired,
  onMissingSlug,
}: UseCloudSyncOptions) {
  const [status, setStatus] = useState<LoadStatus>("loading");
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [isOffline, setIsOffline] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [loadingContentPageId, setLoadingContentPageId] = useState<string | null>(
    null
  );
  const [failedContentPageId, setFailedContentPageId] = useState<string | null>(
    null
  );

  const lastSyncAtRef = useRef(0);
  const inFlightContentFetchesRef = useRef<
    Map<string, Promise<WorkspacePage | null>>
  >(new Map());
  const pageSyncSeqRef = useRef<Map<string, number>>(new Map());
  const saveTimersRef = useRef<Map<string, number>>(new Map());
  const pendingPatchesRef = useRef<Map<string, PageSyncPatch>>(new Map());
  const failedPatchesRef = useRef<Map<string, PageSyncPatch>>(new Map());
  const saveAbortControllersRef = useRef<Map<string, AbortController>>(new Map());
  const retryFailedCloudSavesRef = useRef<() => Promise<void>>(() =>
    Promise.resolve()
  );
  const inFlightCloudSavesRef = useRef<Set<Promise<void>>>(new Set());
  const pendingCloudSavesRef = useRef(0);
  const onAuthExpiredRef = useRef(onAuthExpired);
  onAuthExpiredRef.current = onAuthExpired;
  const onMissingSlugRef = useRef(onMissingSlug);
  onMissingSlugRef.current = onMissingSlug;

  const ensurePageContentLoaded = useCallback(
    async (pageId: string): Promise<WorkspacePage | null> => {
      const current = pagesRef.current.find((p) => p.id === pageId) ?? null;
      if (!current) return null;
      if (current.content_loaded !== false) return current;
      if (
        !isSupabaseConfigured() ||
        (typeof navigator !== "undefined" && !navigator.onLine)
      ) {
        setFailedContentPageId(pageId);
        return current;
      }

      const existingPromise = inFlightContentFetchesRef.current.get(pageId);
      if (existingPromise) return existingPromise;

      setFailedContentPageId((prev) => (prev === pageId ? null : prev));
      setLoadingContentPageId(pageId);
      const task = (async () => {
        try {
          const payload = await fetchRemotePageContent(
            pageId,
            undefined,
            authRoleRef.current === "admin"
          );
          if (!payload) {
            setFailedContentPageId(pageId);
            return current;
          }
          if (
            saveTimersRef.current.has(pageId) ||
            pendingPatchesRef.current.has(pageId)
          ) {
            return pagesRef.current.find((item) => item.id === pageId) ?? current;
          }
          const latest =
            pagesRef.current.find((item) => item.id === pageId) ?? current;
          const hydratedPage: WorkspacePage = {
            ...latest,
            content_md: payload.content_md,
            blocks: payload.blocks,
            updated_at: payload.updated_at,
            content_loaded: true,
          };
          setPages((prev) => {
            const next = prev.map((item) =>
              item.id === pageId ? hydratedPage : item
            );
            saveOfflinePagesSnapshot(next);
            return next;
          });
          await upsertCachedPage(hydratedPage, { force: true });
          setSidePeekPage((prev) =>
            prev && prev.id === pageId ? hydratedPage : prev
          );
          setFailedContentPageId((prev) => (prev === pageId ? null : prev));
          return hydratedPage;
        } catch (error) {
          setFailedContentPageId(pageId);
          setErrorMessage(
            error instanceof Error
              ? error.message
              : "Gagal memuat isi halaman dari Database."
          );
          return current;
        } finally {
          inFlightContentFetchesRef.current.delete(pageId);
          setLoadingContentPageId((prev) => (prev === pageId ? null : prev));
        }
      })();

      inFlightContentFetchesRef.current.set(pageId, task);
      return task;
    },
    [authRoleRef, pagesRef, setErrorMessage, setPages, setSidePeekPage]
  );

  const syncFromSupabase = useCallback(
    async (includeDrafts: boolean, silent = false) => {
      if (!isSupabaseConfigured()) {
        setStatus("ready");
        if (!silent) {
          setSyncMessage(
            "Menampilkan cache lokal. Konfigurasi Supabase belum diisi."
          );
        }
        return;
      }

      if (typeof navigator !== "undefined" && !navigator.onLine) {
        const offlinePages = loadOfflinePagesSnapshot(includeDrafts);
        if (offlinePages.length > 0 && pagesRef.current.length === 0) {
          setPages(offlinePages);
        }
        setIsOffline(true);
        setStatus("ready");
        return;
      }

      if (!silent) {
        setSyncing(true);
        setErrorMessage(null);
      }
      try {
        const remote = await fetchRemotePageSummaries(includeDrafts);
        if (
          silent &&
          (saveTimersRef.current.size > 0 ||
            pendingCloudSavesRef.current > 0 ||
            failedPatchesRef.current.size > 0)
        ) {
          return;
        }
        const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
        const nowMs = Date.now();
        const expiredRoots = includeDrafts
          ? remote.filter(
              (item) =>
                isLegacyMainSection(item) ||
                (Boolean(item.deleted_at) &&
                  !Number.isNaN(Date.parse(item.deleted_at!)) &&
                  nowMs - Date.parse(item.deleted_at!) > THIRTY_DAYS_MS)
            )
          : [];
        const expiredIds =
          expiredRoots.length > 0
            ? collectSubtreeIds(
                remote,
                expiredRoots.map((item) => item.id)
              )
            : new Set<string>();
        if (expiredIds.size > 0) {
          const remoteDepthMap = new Map(remote.map((item) => [item.id, item]));
          const toPurge = remote
            .filter((item) => expiredIds.has(item.id))
            .sort(
              (a, b) =>
                getPageDepth(b, remoteDepthMap) - getPageDepth(a, remoteDepthMap)
            );
          for (const item of toPurge) {
            try {
              await deleteRemotePagePermanently(item.id);
            } catch {
              // Ignore already-cascaded rows in PostgreSQL.
            }
          }
        }
        const cleanedRemote =
          expiredIds.size > 0
            ? remote.filter((item) => !expiredIds.has(item.id))
            : remote;

        const pendingDirtyIds = new Set<string>([
          ...saveTimersRef.current.keys(),
          ...pendingPatchesRef.current.keys(),
          ...failedPatchesRef.current.keys(),
        ]);
        const mergedRemote = await mergeRemotePageSummaries(cleanedRemote, {
          pendingDirtyIds,
        });
        saveOfflinePagesSnapshot(mergedRemote);
        setPages(mergedRemote);
        setIsOffline(false);
        lastSyncAtRef.current = Date.now();

        const remoteById = new Map(mergedRemote.map((item) => [item.id, item]));
        const roleForSync: AccessRole = includeDrafts ? "admin" : "guest";
        const accessible = mergedRemote.filter((item) =>
          isPageAccessibleToRole(item, remoteById, roleForSync)
        );
        const urlSlug =
          typeof window !== "undefined"
            ? new URLSearchParams(window.location.search).get("page")
            : null;
        const matchedBySlug = urlSlug
          ? accessible.find((item) => item.slug === urlSlug)
          : null;

        if (urlSlug && !matchedBySlug) {
          if (onMissingSlugRef.current) {
            await onMissingSlugRef.current(urlSlug);
          } else {
            syncUrlQuery(null);
          }
        } else if (matchedBySlug) {
          setActivePageId(matchedBySlug.id);
          setNavHistory({ stack: [matchedBySlug.id], index: 0 });
        }

        if (!matchedBySlug && !urlSlug) {
          setActivePageId((prev) => {
            const nextId =
              prev && accessible.some((item) => item.id === prev) ? prev : null;
            if (nextId !== prev) {
              setNavHistory({ stack: [nextId], index: 0 });
            }
            return nextId;
          });
        }

        setStatus("ready");
        if (!silent) {
          setSyncMessage("Sync berhasil diperbarui dari Database.");
        }
      } catch (error) {
        if (silent) return;
        const fallbackPages =
          pagesRef.current.length > 0
            ? pagesRef.current
            : loadOfflinePagesSnapshot(includeDrafts);
        if (fallbackPages.length > 0) {
          if (pagesRef.current.length === 0) setPages(fallbackPages);
          setIsOffline(true);
          setStatus("ready");
          setSyncMessage("Koneksi terputus. Menampilkan cache offline (Mode Baca).");
        } else {
          const message =
            error instanceof Error ? error.message : "Gagal melakukan Sync.";
          setErrorMessage(message);
          setStatus((prev) => (prev === "loading" ? "error" : prev));
        }
      } finally {
        if (!silent) {
          setSyncing(false);
        }
      }
    },
    [pagesRef, setActivePageId, setErrorMessage, setNavHistory, setPages, setSyncMessage]
  );

  const pushPagePatchToCloud = useCallback(
    (pageId: string, patch: PageSyncPatch, expectedSeq?: number): Promise<void> => {
      if (!isSupabaseConfigured()) {
        if (
          saveTimersRef.current.size === 0 &&
          pendingCloudSavesRef.current === 0 &&
          failedPatchesRef.current.size === 0
        ) {
          setSaveState("saved");
        }
        return Promise.resolve();
      }

      if (typeof navigator !== "undefined" && !navigator.onLine) {
        failedPatchesRef.current.set(pageId, {
          ...(failedPatchesRef.current.get(pageId) ?? {}),
          ...patch,
        });
        setSaveState("error");
        return Promise.resolve();
      }

      const previousController = saveAbortControllersRef.current.get(pageId);
      if (previousController) {
        previousController.abort();
      }
      const controller = new AbortController();
      saveAbortControllersRef.current.set(pageId, controller);
      const seq = expectedSeq ?? (pageSyncSeqRef.current.get(pageId) ?? 0);

      pendingCloudSavesRef.current += 1;
      const promise = updateRemotePage(pageId, patch, controller.signal)
        .then((updated) => {
          if (controller.signal.aborted) return;
          if ((pageSyncSeqRef.current.get(pageId) ?? 0) !== seq) return;
          failedPatchesRef.current.delete(pageId);
          void upsertCachedPage(updated, { force: true });
        })
        .catch((error) => {
          if (
            controller.signal.aborted ||
            (error instanceof Error && error.name === "AbortError")
          ) {
            return;
          }
          failedPatchesRef.current.set(pageId, {
            ...(failedPatchesRef.current.get(pageId) ?? {}),
            ...patch,
          });
          setSaveState("error");
        })
        .finally(() => {
          if (saveAbortControllersRef.current.get(pageId) === controller) {
            saveAbortControllersRef.current.delete(pageId);
          }
          pendingCloudSavesRef.current = Math.max(
            0,
            pendingCloudSavesRef.current - 1
          );
          inFlightCloudSavesRef.current.delete(promise);
          if (saveTimersRef.current.size === 0 && pendingCloudSavesRef.current === 0) {
            setSaveState(failedPatchesRef.current.size > 0 ? "error" : "saved");
          }
        });
      inFlightCloudSavesRef.current.add(promise);
      return promise;
    },
    []
  );

  const retryFailedCloudSaves = useCallback(async () => {
    const failedEntries = Array.from(failedPatchesRef.current.entries());
    if (failedEntries.length === 0) return;
    failedPatchesRef.current.clear();
    setErrorMessage(null);
    setSaveState("saving");
    await Promise.all(
      failedEntries.map(([pageId, patch]) => pushPagePatchToCloud(pageId, patch))
    );
  }, [pushPagePatchToCloud, setErrorMessage]);
  retryFailedCloudSavesRef.current = retryFailedCloudSaves;

  const flushPendingCloudSync = useCallback(async () => {
    const queued = Array.from(pendingPatchesRef.current.entries());
    pendingPatchesRef.current.clear();
    const failed = Array.from(failedPatchesRef.current.entries());
    failedPatchesRef.current.clear();

    const combined = new Map<string, PageSyncPatch>();
    for (const [pageId, patch] of failed) {
      combined.set(pageId, patch);
    }
    for (const [pageId, patch] of queued) {
      const timerId = saveTimersRef.current.get(pageId);
      if (timerId) {
        window.clearTimeout(timerId);
        saveTimersRef.current.delete(pageId);
      }
      combined.set(pageId, { ...(combined.get(pageId) ?? {}), ...patch });
    }

    const newlyStarted = Array.from(combined.entries()).map(([pageId, patch]) =>
      pushPagePatchToCloud(pageId, patch)
    );
    await Promise.all([
      ...newlyStarted,
      ...Array.from(inFlightCloudSavesRef.current),
    ]);
  }, [pushPagePatchToCloud]);

  const scheduleCloudSync = useCallback(
    (pageId: string, patch: PageSyncPatch) => {
      setSaveState("saving");
      const nextSeq = (pageSyncSeqRef.current.get(pageId) ?? 0) + 1;
      pageSyncSeqRef.current.set(pageId, nextSeq);

      const mergedPatch: PageSyncPatch = {
        ...(failedPatchesRef.current.get(pageId) ?? {}),
        ...(pendingPatchesRef.current.get(pageId) ?? {}),
        ...patch,
      };
      failedPatchesRef.current.delete(pageId);
      pendingPatchesRef.current.set(pageId, mergedPatch);

      const activeController = saveAbortControllersRef.current.get(pageId);
      if (activeController) {
        activeController.abort();
        saveAbortControllersRef.current.delete(pageId);
      }

      const existingTimer = saveTimersRef.current.get(pageId);
      if (existingTimer) {
        window.clearTimeout(existingTimer);
      }

      const timerId = window.setTimeout(() => {
        saveTimersRef.current.delete(pageId);
        const latestPatch = pendingPatchesRef.current.get(pageId);
        pendingPatchesRef.current.delete(pageId);
        if (!latestPatch) return;
        void pushPagePatchToCloud(pageId, latestPatch, nextSeq);
      }, CLOUD_SYNC_DEBOUNCE_MS);
      saveTimersRef.current.set(pageId, timerId);
    },
    [pushPagePatchToCloud]
  );

  // Register SW, connectivity listeners, and cross-device visibility sync.
  useEffect(() => {
    if (typeof window === "undefined") return;
    setIsOffline(!navigator.onLine);

    if ("serviceWorker" in navigator) {
      void navigator.serviceWorker.register("/sw.js").catch(() => {
        // Ignore registration issues in unsupported or private environments.
      });
    }

    function handleOnline() {
      setIsOffline(false);
      void retryFailedCloudSavesRef.current().finally(() => {
        const isAdmin = authRoleRef.current === "admin";
        void syncFromSupabase(isAdmin, !isAdmin);
      });
    }
    function handleOffline() {
      setIsOffline(true);
    }

    function maybeCrossDeviceSync() {
      if (document.visibilityState !== "visible" || !navigator.onLine) return;
      if (Date.now() - lastSyncAtRef.current < 15_000) return;
      if (
        saveTimersRef.current.size > 0 ||
        pendingCloudSavesRef.current > 0 ||
        failedPatchesRef.current.size > 0
      ) {
        return;
      }
      const activeEl = document.activeElement;
      if (
        activeEl &&
        (activeEl.tagName === "INPUT" ||
          activeEl.tagName === "TEXTAREA" ||
          (activeEl as HTMLElement).isContentEditable)
      ) {
        return;
      }
      void syncFromSupabase(authRoleRef.current === "admin", true);
    }

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    window.addEventListener("focus", maybeCrossDeviceSync);
    document.addEventListener("visibilitychange", maybeCrossDeviceSync);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("focus", maybeCrossDeviceSync);
      document.removeEventListener("visibilitychange", maybeCrossDeviceSync);
    };
  }, [authRoleRef, syncFromSupabase]);

  // Downgrade UI immediately to Guest when server-side HTTP-only Admin session expires.
  useEffect(() => {
    function handleAuthExpired() {
      if (authRoleRef.current !== "admin") return;
      authRoleRef.current = "guest";
      onAuthExpiredRef.current(GUEST_STATE);
      void syncFromSupabase(false, true);
    }

    async function verifyActiveAdminSession() {
      if (
        document.visibilityState !== "visible" ||
        !navigator.onLine ||
        authRoleRef.current !== "admin"
      ) {
        return;
      }
      const latestAuth = await getCurrentAuthState();
      if (latestAuth.role !== "admin") {
        handleAuthExpired();
      }
    }

    window.addEventListener("cloudnote:auth-expired", handleAuthExpired);
    window.addEventListener("focus", verifyActiveAdminSession);
    return () => {
      window.removeEventListener("cloudnote:auth-expired", handleAuthExpired);
      window.removeEventListener("focus", verifyActiveAdminSession);
    };
  }, [authRoleRef, syncFromSupabase]);

  useEffect(() => {
    const timers = saveTimersRef.current;
    const controllers = saveAbortControllersRef.current;
    return () => {
      for (const timerId of timers.values()) {
        window.clearTimeout(timerId);
      }
      timers.clear();
      for (const controller of controllers.values()) {
        controller.abort();
      }
      controllers.clear();
    };
  }, []);

  useEffect(() => {
    if (saveState !== "saving" && saveState !== "error") return;
    function onBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [saveState]);

  return {
    status,
    setStatus,
    saveState,
    setSaveState,
    isOffline,
    syncing,
    loadingContentPageId,
    failedContentPageId,
    ensurePageContentLoaded,
    syncFromSupabase,
    scheduleCloudSync,
    flushPendingCloudSync,
    retryFailedCloudSaves,
  };
}
