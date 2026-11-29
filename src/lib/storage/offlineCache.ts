import type { WorkspacePage } from "@/types/workspace";

const OFFLINE_CACHE_KEY = "shanz_workspace_offline_pages_v1";

interface OfflineSnapshot {
  savedAt: string;
  pages: WorkspacePage[];
}

export function saveOfflinePagesSnapshot(pages: WorkspacePage[]): void {
  if (typeof window === "undefined") return;
  try {
    const payload: OfflineSnapshot = {
      savedAt: new Date().toISOString(),
      pages,
    };
    window.localStorage.setItem(OFFLINE_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore quota or private-browsing storage errors.
  }
}

export function loadOfflinePagesSnapshot(includeDrafts: boolean): WorkspacePage[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(OFFLINE_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Partial<OfflineSnapshot>;
    if (!Array.isArray(parsed.pages)) return [];
    return includeDrafts
      ? parsed.pages
      : parsed.pages.filter((p) => p && p.is_published && !p.deleted_at);
  } catch {
    return [];
  }
}
