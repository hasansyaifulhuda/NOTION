import Dexie, { type EntityTable } from "dexie";
import {
  MAX_VERSION_SNAPSHOTS_PER_PAGE,
  migratePageSchema,
} from "@/lib/schemaMigration";
import type {
  DevicePreference,
  MediaOutboxEntry,
  PageMark,
  PageVersionReason,
  PageVersionSnapshot,
  WorkspacePage,
} from "@/types/workspace";

const MAX_VERSIONS_PER_PAGE = 10;

class ShanzLocalDB extends Dexie {
  pages!: EntityTable<WorkspacePage, "id">;
  device_preferences!: EntityTable<DevicePreference, "key">;
  page_marks!: EntityTable<PageMark, "page_id">;
  page_versions!: EntityTable<PageVersionSnapshot, "id">;
  media_outbox!: EntityTable<MediaOutboxEntry, "id">;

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
    this.version(3).stores({
      pages:
        "id, parent_id, slug, position, is_published, deleted_at, updated_at, [parent_id+position], [is_published+deleted_at]",
      device_preferences: "key, updated_at",
      page_marks: "page_id, is_pinned, read_status, updated_at",
    });
    this.version(4).stores({
      pages:
        "id, parent_id, slug, position, is_published, deleted_at, updated_at, [parent_id+position], [is_published+deleted_at]",
      device_preferences: "key, updated_at",
      page_marks: "page_id, is_pinned, read_status, updated_at",
      page_versions: "id, page_id, created_at, [page_id+created_at]",
    });
    this.version(5).stores({
      pages:
        "id, parent_id, slug, position, is_published, deleted_at, updated_at, [parent_id+position], [is_published+deleted_at]",
      device_preferences: "key, updated_at",
      page_marks: "page_id, is_pinned, read_status, updated_at",
      page_versions: "id, page_id, created_at, [page_id+created_at]",
      media_outbox: "id, pageId, blockId, createdAt",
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
    local_highlights: [],
    font_family: "sans",
    font_size: "md",
    full_width: false,
    small_text: false,
    updated_at: new Date().toISOString(),
  };
}

function normalizePageMark(raw: Partial<PageMark> & { page_id: string }): PageMark {
  const base = createDefaultPageMark(raw.page_id);
  return {
    ...base,
    ...raw,
    page_id: raw.page_id,
    is_pinned: Boolean(raw.is_pinned),
    is_locked: Boolean(raw.is_locked),
    read_status:
      raw.read_status === "reading" || raw.read_status === "done"
        ? raw.read_status
        : "none",
    local_highlights: Array.isArray(raw.local_highlights)
      ? raw.local_highlights
      : [],
    font_family:
      raw.font_family === "serif" || raw.font_family === "mono"
        ? raw.font_family
        : "sans",
    font_size:
      raw.font_size === "sm" || raw.font_size === "lg"
        ? raw.font_size
        : raw.small_text
          ? "sm"
          : "md",
    full_width: Boolean(raw.full_width),
    small_text: Boolean(raw.small_text),
    updated_at:
      typeof raw.updated_at === "string" && raw.updated_at
        ? raw.updated_at
        : base.updated_at,
  };
}

function normalizeCachedPage(page: WorkspacePage): WorkspacePage {
  return migratePageSchema(page);
}

export async function getCachedPages(
  includeDrafts: boolean
): Promise<WorkspacePage[]> {
  const db = getDb();
  if (!db) return [];

  try {
    const all = (await db.pages.orderBy("position").toArray()).map(
      normalizeCachedPage
    );
    return includeDrafts
      ? all
      : all.filter((page) => page.is_published && !page.deleted_at);
  } catch {
    return [];
  }
}

export async function getCachedPageById(
  id: string
): Promise<WorkspacePage | null> {
  const db = getDb();
  if (!db) return null;
  try {
    const found = await db.pages.get(id);
    return found ? migratePageSchema(found) : null;
  } catch {
    return null;
  }
}

export async function getCachedPagesByParent(
  parentId: string | null,
  includeDrafts: boolean
): Promise<WorkspacePage[]> {
  const db = getDb();
  if (!db) return [];

  try {
    const rows =
      parentId === null
        ? (await db.pages.orderBy("position").toArray()).filter(
            (page) => page.parent_id === null
          )
        : await db.pages
            .where("[parent_id+position]")
            .between([parentId, Dexie.minKey], [parentId, Dexie.maxKey])
            .toArray();
    return includeDrafts
      ? rows
      : rows.filter((page) => page.is_published && !page.deleted_at);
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

function parseTimestampMs(iso: string | null | undefined): number {
  if (!iso || typeof iso !== "string") return 0;
  const parsed = Date.parse(iso);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Merges lightweight remote metadata summaries into IndexedDB while preserving
 * already-hydrated blocks/content_md whenever Supabase's updated_at matches local cache.
 * Records in `pendingDirtyIds` keep local offline edits until pushed to Supabase.
 */
export async function mergeRemotePageSummaries(
  summaries: WorkspacePage[],
  options?: { pendingDirtyIds?: ReadonlySet<string> }
): Promise<WorkspacePage[]> {
  const db = getDb();
  if (!db) return summaries;
  const dirtyIds = options?.pendingDirtyIds;

  try {
    let merged: WorkspacePage[] = summaries;
    await db.transaction("rw", db.pages, async () => {
      const existingRows = await db.pages.toArray();
      const existingById = new Map(existingRows.map((row) => [row.id, row]));

      merged = summaries.map((summary) => {
        const cached = existingById.get(summary.id);
        if (!cached) return summary;

        const remoteMs = parseTimestampMs(summary.updated_at);
        const cachedMs = parseTimestampMs(cached.updated_at);

        if (dirtyIds?.has(summary.id) && cachedMs >= remoteMs) {
          return cached;
        }

        if (cached.content_loaded !== false && cachedMs === remoteMs && remoteMs > 0) {
          return {
            ...summary,
            content_md: cached.content_md,
            blocks: cached.blocks,
            content_loaded: true,
          };
        }
        return summary;
      });

      const validIds = new Set(merged.map((item) => item.id));
      const staleIds = existingRows
        .filter((row) => !validIds.has(row.id) && !dirtyIds?.has(row.id))
        .map((row) => row.id);

      if (staleIds.length > 0) {
        await db.pages.bulkDelete(staleIds);
      }
      if (merged.length > 0) {
        await db.pages.bulkPut(merged);
      }
    });
    return merged;
  } catch {
    return summaries;
  }
}

function shouldKeepExistingRow(
  existing: WorkspacePage | undefined,
  incoming: WorkspacePage,
  force: boolean
): boolean {
  if (!existing || force) return false;
  const existingMs = parseTimestampMs(existing.updated_at);
  const incomingMs = parseTimestampMs(incoming.updated_at);
  return existingMs > incomingMs;
}

export async function upsertCachedPage(
  page: WorkspacePage,
  options?: { force?: boolean }
): Promise<void> {
  const db = getDb();
  if (!db) return;
  const force = Boolean(options?.force);
  try {
    await db.transaction("rw", db.pages, async () => {
      const existing = await db.pages.get(page.id);
      if (shouldKeepExistingRow(existing, page, force)) return;
      await db.pages.put(page);
    });
  } catch {
    // Ignore IndexedDB quota or private-browsing failures.
  }
}

export async function upsertCachedPages(
  pages: WorkspacePage[],
  options?: { force?: boolean }
): Promise<void> {
  if (pages.length === 0) return;
  const db = getDb();
  if (!db) return;
  const force = Boolean(options?.force);
  try {
    await db.transaction("rw", db.pages, async () => {
      if (force) {
        await db.pages.bulkPut(pages);
        return;
      }
      const existingRows = await db.pages.bulkGet(pages.map((p) => p.id));
      const toWrite: WorkspacePage[] = [];
      for (let i = 0; i < pages.length; i += 1) {
        const incoming = pages[i]!;
        const existing = existingRows[i];
        if (!shouldKeepExistingRow(existing, incoming, false)) {
          toWrite.push(incoming);
        }
      }
      if (toWrite.length > 0) {
        await db.pages.bulkPut(toWrite);
      }
    });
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
      if (row && typeof row.page_id === "string" && row.page_id) {
        map[row.page_id] = normalizePageMark(row);
      }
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
  const base = existing
    ? normalizePageMark(existing)
    : createDefaultPageMark(pageId);
  const next: PageMark = normalizePageMark({
    ...base,
    ...patch,
    page_id: pageId,
    updated_at: new Date().toISOString(),
  });

  if (db) {
    try {
      await db.page_marks.put(next);
    } catch {
      // Ignore IndexedDB quota or private-browsing failures.
    }
  }
  return next;
}

export async function getAllDevicePreferences(): Promise<DevicePreference[]> {
  const db = getDb();
  if (!db) return [];
  try {
    return await db.device_preferences.toArray();
  } catch {
    return [];
  }
}

export async function replacePageMarksAndPreferences(
  marks: PageMark[],
  preferences: DevicePreference[]
): Promise<void> {
  const db = getDb();
  if (!db) return;
  try {
    await db.transaction("rw", db.page_marks, db.device_preferences, async () => {
      if (marks.length > 0) {
        await db.page_marks.bulkPut(marks.map((m) => normalizePageMark(m)));
      }
      if (preferences.length > 0) {
        await db.device_preferences.bulkPut(preferences);
      }
    });
  } catch {
    // Ignore IndexedDB quota or private-browsing failures.
  }
}

export async function resetAllDeviceMarks(): Promise<void> {
  const db = getDb();
  if (!db) return;

  try {
    await db.transaction("rw", db.page_marks, db.device_preferences, async () => {
      await db.page_marks.clear();
      await db.device_preferences.delete("recent_page_ids");
    });
  } catch {
    // Ignore IndexedDB errors.
  }
}

export async function savePageVersionSnapshot(
  page: WorkspacePage,
  reason: PageVersionReason,
  summary?: string
): Promise<PageVersionSnapshot | null> {
  const db = getDb();
  if (!db) return null;

  const snapshot: PageVersionSnapshot = {
    id: crypto.randomUUID(),
    page_id: page.id,
    title: page.title,
    content_md: typeof page.content_md === "string" ? page.content_md : "",
    blocks: structuredClone(page.blocks),
    reason,
    ...(summary ? { summary } : {}),
    created_at: new Date().toISOString(),
  };

  try {
    await db.transaction("rw", db.page_versions, async () => {
      await db.page_versions.put(snapshot);
      const existing = await db.page_versions
        .where("[page_id+created_at]")
        .between([page.id, Dexie.minKey], [page.id, Dexie.maxKey])
        .toArray();
      if (existing.length > MAX_VERSIONS_PER_PAGE) {
        const overflow = existing
          .sort((a, b) => a.created_at.localeCompare(b.created_at))
          .slice(0, existing.length - MAX_VERSIONS_PER_PAGE);
        if (overflow.length > 0) {
          await db.page_versions.bulkDelete(overflow.map((v) => v.id));
        }
      }
    });
    return snapshot;
  } catch {
    return null;
  }
}

export async function getPageVersionSnapshots(
  pageId: string
): Promise<PageVersionSnapshot[]> {
  const db = getDb();
  if (!db) return [];
  try {
    const rows = await db.page_versions
      .where("[page_id+created_at]")
      .between([pageId, Dexie.minKey], [pageId, Dexie.maxKey])
      .toArray();
    return rows.sort((a, b) => b.created_at.localeCompare(a.created_at));
  } catch {
    return [];
  }
}

export async function pruneAllPageVersions(
  maxPerPage = MAX_VERSION_SNAPSHOTS_PER_PAGE
): Promise<number> {
  const db = getDb();
  if (!db) return 0;
  try {
    const all = await db.page_versions.toArray();
    const byPage = new Map<string, PageVersionSnapshot[]>();
    for (const snap of all) {
      const list = byPage.get(snap.page_id);
      if (list) {
        list.push(snap);
      } else {
        byPage.set(snap.page_id, [snap]);
      }
    }
    const toDelete: string[] = [];
    for (const list of byPage.values()) {
      if (list.length <= maxPerPage) continue;
      list.sort((a, b) => b.created_at.localeCompare(a.created_at));
      for (const overflow of list.slice(maxPerPage)) {
        toDelete.push(overflow.id);
      }
    }
    if (toDelete.length > 0) {
      await db.page_versions.bulkDelete(toDelete);
    }
    return toDelete.length;
  } catch {
    return 0;
  }
}

export async function deletePageVersionSnapshot(
  snapshotId: string
): Promise<void> {
  const db = getDb();
  if (!db) return;
  try {
    await db.page_versions.delete(snapshotId);
  } catch {
    // Ignore IndexedDB delete failures.
  }
}

export async function enqueueMediaOutboxItem(
  entry: MediaOutboxEntry
): Promise<void> {
  const db = getDb();
  if (!db) {
    throw new Error("IndexedDB tidak tersedia pada browser ini.");
  }
  await db.media_outbox.put(entry);
}

export async function getMediaOutboxItems(): Promise<MediaOutboxEntry[]> {
  const db = getDb();
  if (!db) return [];
  try {
    return await db.media_outbox.orderBy("createdAt").toArray();
  } catch {
    return [];
  }
}

export async function getMediaOutboxItem(
  id: string
): Promise<MediaOutboxEntry | null> {
  const db = getDb();
  if (!db) return null;
  try {
    return (await db.media_outbox.get(id)) ?? null;
  } catch {
    return null;
  }
}

export async function countMediaOutboxItems(): Promise<number> {
  const db = getDb();
  if (!db) return 0;
  try {
    return await db.media_outbox.count();
  } catch {
    return 0;
  }
}

export async function incrementMediaOutboxRetry(id: string): Promise<void> {
  const db = getDb();
  if (!db) return;
  try {
    const existing = await db.media_outbox.get(id);
    if (existing) {
      await db.media_outbox.put({
        ...existing,
        retryCount: existing.retryCount + 1,
      });
    }
  } catch {
    // Ignore IndexedDB retry update errors.
  }
}

export async function removeMediaOutboxItem(id: string): Promise<void> {
  const db = getDb();
  if (!db) return;
  try {
    await db.media_outbox.delete(id);
  } catch {
    // Ignore IndexedDB delete errors.
  }
}
