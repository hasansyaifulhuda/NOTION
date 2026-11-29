import Dexie, { type EntityTable } from "dexie";
import type {
  DevicePreference,
  PageMark,
  WorkspacePage,
} from "@/types/workspace";

class ShanzLocalDB extends Dexie {
  pages!: EntityTable<WorkspacePage, "id">;
  device_preferences!: EntityTable<DevicePreference, "key">;
  page_marks!: EntityTable<PageMark, "page_id">;

  constructor() {
    super("shanz_workspace_local");
    this.version(1).stores({
      pages: "id, parent_id, slug, position, is_published, updated_at",
      preferences: "key, updated_at",
    });
    this.version(2).stores({
      pages: "id, parent_id, slug, position, is_published, deleted_at, updated_at",
      device_preferences: "key, updated_at",
      page_marks: "page_id, is_pinned, read_status, updated_at",
    });
  }
}

let dbInstance: ShanzLocalDB | null = null;

function getDb(): ShanzLocalDB | null {
  if (typeof window === "undefined" || typeof indexedDB === "undefined") {
    return null;
  }
  if (!dbInstance) {
    dbInstance = new ShanzLocalDB();
  }
  return dbInstance;
}

export function createDefaultPageMark(pageId: string): PageMark {
  return {
    page_id: pageId,
    is_pinned: false,
    is_locked: false,
    read_status: "none",
    sticky_note: "",
    local_highlights: [],
    font_family: "sans",
    full_width: false,
    small_text: false,
    updated_at: new Date().toISOString(),
  };
}

export async function getCachedPages(
  includeDrafts: boolean
): Promise<WorkspacePage[]> {
  const db = getDb();
  if (!db) return [];

  try {
    const all = await db.pages.orderBy("position").toArray();
    return includeDrafts
      ? all
      : all.filter((page) => page.is_published && !page.deleted_at);
  } catch {
    return [];
  }
}

export async function replaceCachedPages(pages: WorkspacePage[]): Promise<void> {
  const db = getDb();
  if (!db) return;

  try {
    await db.transaction("rw", db.pages, async () => {
      await db.pages.clear();
      if (pages.length > 0) {
        await db.pages.bulkPut(pages);
      }
    });
  } catch {
    // Ignore IndexedDB quota or private-browsing failures.
  }
}

export async function upsertCachedPage(page: WorkspacePage): Promise<void> {
  const db = getDb();
  if (!db) return;
  try {
    await db.pages.put(page);
  } catch {
    // Ignore IndexedDB quota or private-browsing failures.
  }
}

export async function removeCachedPage(id: string): Promise<void> {
  const db = getDb();
  if (!db) return;
  try {
    await db.pages.delete(id);
  } catch {
    // Ignore IndexedDB errors.
  }
}

export async function getDevicePreference(key: string): Promise<string | null> {
  const db = getDb();
  if (!db) return null;

  try {
    const entry = await db.device_preferences.get(key);
    return entry?.value ?? null;
  } catch {
    return null;
  }
}

export async function setDevicePreference(
  key: string,
  value: string
): Promise<void> {
  const db = getDb();
  if (!db) return;

  try {
    await db.device_preferences.put({
      key,
      value,
      updated_at: new Date().toISOString(),
    });
  } catch {
    // Ignore IndexedDB quota or private-browsing failures.
  }
}

export async function getAllPageMarks(): Promise<Record<string, PageMark>> {
  const db = getDb();
  if (!db) return {};

  try {
    const rows = await db.page_marks.toArray();
    const map: Record<string, PageMark> = {};
    for (const row of rows) {
      map[row.page_id] = row;
    }
    return map;
  } catch {
    return {};
  }
}

export async function upsertPageMark(
  pageId: string,
  patch: Partial<Omit<PageMark, "page_id" | "updated_at">>
): Promise<PageMark> {
  const db = getDb();
  let existing: PageMark | undefined;
  try {
    existing = db ? await db.page_marks.get(pageId) : undefined;
  } catch {
    existing = undefined;
  }
  const next: PageMark = {
    ...(existing ?? createDefaultPageMark(pageId)),
    ...patch,
    page_id: pageId,
    updated_at: new Date().toISOString(),
  };

  if (db) {
    try {
      await db.page_marks.put(next);
    } catch {
      // Ignore IndexedDB quota or private-browsing failures.
    }
  }
  return next;
}

export async function resetAllDeviceMarks(): Promise<void> {
  const db = getDb();
  if (!db) return;

  await db.transaction("rw", db.page_marks, db.device_preferences, async () => {
    await db.page_marks.clear();
    await db.device_preferences.delete("recent_page_ids");
  });
}
