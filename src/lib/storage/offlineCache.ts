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

export function clearOfflinePagesSnapshot(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(OFFLINE_CACHE_KEY);
  } catch {
    // Ignore storage removal restrictions.
  }
}

export function loadOfflinePagesSnapshot(includeDrafts: boolean): WorkspacePage[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(OFFLINE_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Partial<OfflineSnapshot>;
    if (!Array.isArray(parsed.pages)) return [];
    const valid = parsed.pages.filter(
      (p): p is WorkspacePage =>
        Boolean(
          p &&
            typeof p.id === "string" &&
            typeof p.slug === "string" &&
            typeof p.updated_at === "string"
        )
    );
    return includeDrafts
      ? valid
      : valid.filter((p) => p.is_published && !p.deleted_at);
  } catch {
    return [];
  }
}
