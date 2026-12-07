import type { WorkspacePage } from "@/types/workspace";

const OFFLINE_CACHE_KEY = "shanz_workspace_offline_pages_v1";
const MAX_LOCALSTORAGE_SNAPSHOT_BYTES = 45_000;

interface OfflineSnapshot {
  savedAt: string;
  pages: WorkspacePage[];
}

function stripHeavyContentForLocalStorage(page: WorkspacePage): WorkspacePage {
  const meta =
    !Array.isArray(page.blocks) && page.blocks?.meta ? page.blocks.meta : undefined;
  return {
    id: page.id,
    parent_id: page.parent_id,
    slug: page.slug,
    title: page.title,
    icon: page.icon,
    cover_url: page.cover_url,
    content_md: "",
    blocks: meta
      ? { type: "doc", content: [], blocks: [], meta }
      : { type: "doc", content: [], blocks: [] },
    position: page.position,
    is_published: page.is_published,
    deleted_at: page.deleted_at,
    created_at: page.created_at,
    updated_at: page.updated_at,
    content_loaded: false,
  };
}

/**
 * Stores only lightweight directory metadata (<45 KB) in localStorage as a cold fallback.
 * Full hydrated blocks & markdown are stored exclusively per-row inside Dexie IndexedDB.
 */
export function saveOfflinePagesSnapshot(pages: WorkspacePage[]): void {
  if (typeof window === "undefined") return;
  try {
    const slimPages = pages
      .filter((p) => !p.deleted_at)
      .map(stripHeavyContentForLocalStorage);
    const payload: OfflineSnapshot = {
      savedAt: new Date().toISOString(),
      pages: slimPages,
    };
    const serialized = JSON.stringify(payload);
    if (serialized.length <= MAX_LOCALSTORAGE_SNAPSHOT_BYTES) {
      window.localStorage.setItem(OFFLINE_CACHE_KEY, serialized);
      return;
    }

    // Trim oldest non-root entries if workspace metadata exceeds 45 KB cap.
    const rootFirst = slimPages.filter((p) => p.parent_id === null);
    const fallbackSerialized = JSON.stringify({
      savedAt: payload.savedAt,
      pages: rootFirst,
    });
    if (fallbackSerialized.length <= MAX_LOCALSTORAGE_SNAPSHOT_BYTES) {
      window.localStorage.setItem(OFFLINE_CACHE_KEY, fallbackSerialized);
    }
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
