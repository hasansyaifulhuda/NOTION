import {
  getFolderContentSections,
  isFolderPage,
  isSectionPage,
} from "@/lib/blocks";
import { getCachedPages } from "@/lib/storage/dexie";
import {
  fetchRemotePages,
  getSupabaseClient,
  isSupabaseConfigured,
} from "@/lib/storage/supabase";
import type { WorkspacePage } from "@/types/workspace";

export const DATABASE_FREE_LIMIT_BYTES = 500_000_000; // 0.500 GB / 500 MB
export const STORAGE_FREE_LIMIT_BYTES = 1_000_000_000; // 1.000 GB / 1 GB

export interface LargestPageEntry {
  id: string;
  title: string;
  icon: string | null;
  isFolder: boolean;
  bytes: number;
}

export interface WorkspaceStorageStats {
  scannedAt: string;
  source: "supabase" | "local";
  databaseBytes: number;
  databaseLimitBytes: number;
  databasePercent: number;
  storageBytes: number;
  storageLimitBytes: number;
  storagePercent: number;
  storageBucketsCount: number;
  storageFilesCount: number;
  storageRestricted: boolean;
  localCacheBytes: number | null;
  localQuotaBytes: number | null;
  totalRecords: number;
  folderCount: number;
  sectionCount: number;
  fileCount: number;
  trashCount: number;
  largestPages: LargestPageEntry[];
}

export function formatGb(bytes: number): string {
  const safe = Math.max(0, Number.isFinite(bytes) ? bytes : 0);
  return `${(safe / 1_000_000_000).toFixed(3)} GB`;
}

export function formatMb(bytes: number): string {
  const safe = Math.max(0, Number.isFinite(bytes) ? bytes : 0);
  return `${(safe / 1_000_000).toFixed(2)} MB`;
}

export function formatSizeCompact(bytes: number): string {
  const safe = Math.max(0, Number.isFinite(bytes) ? bytes : 0);
  if (safe < 1_000) return `${Math.round(safe)} B`;
  if (safe < 1_000_000) return `${(safe / 1_000).toFixed(1)} KB`;
  if (safe < 1_000_000_000) return `${(safe / 1_000_000).toFixed(2)} MB`;
  return `${(safe / 1_000_000_000).toFixed(3)} GB`;
}

function measurePageUtf8Bytes(page: WorkspacePage, encoder: TextEncoder): number {
  let blocksJson = "null";
  try {
    blocksJson = JSON.stringify(page.blocks ?? null) ?? "null";
  } catch {
    blocksJson = "null";
  }
  const combined = `${page.title ?? ""}${page.content_md ?? ""}${blocksJson}`;
  return encoder.encode(combined).byteLength;
}

async function scanSupabaseStorageUsage(): Promise<{
  bytes: number;
  bucketsCount: number;
  filesCount: number;
  restricted: boolean;
}> {
  const client = getSupabaseClient();
  if (!client) {
    return { bytes: 0, bucketsCount: 0, filesCount: 0, restricted: false };
  }

  try {
    const { data: buckets, error } = await client.storage.listBuckets();
    if (error || !buckets) {
      return { bytes: 0, bucketsCount: 0, filesCount: 0, restricted: true };
    }

    let totalBytes = 0;
    let totalFiles = 0;
    let restricted = false;

    for (const bucket of buckets) {
      const prefixQueue: string[] = [""];
      const visitedPrefixes = new Set<string>();
      const MAX_FOLDER_SCANS = 40;

      while (prefixQueue.length > 0 && visitedPrefixes.size < MAX_FOLDER_SCANS) {
        const prefix = prefixQueue.shift()!;
        if (visitedPrefixes.has(prefix)) continue;
        visitedPrefixes.add(prefix);

        const { data: entries, error: listError } = await client.storage
          .from(bucket.name)
          .list(prefix, { limit: 1000 });

        if (listError) {
          restricted = true;
          break;
        }

        for (const entry of entries ?? []) {
          if (!entry.name) continue;
          // Folders returned by Supabase Storage list() have id === null.
          if (entry.id === null) {
            const nextPrefix = `${prefix}${entry.name}/`;
            if (!visitedPrefixes.has(nextPrefix)) {
              prefixQueue.push(nextPrefix);
            }
            continue;
          }

          totalFiles += 1;
          const rawSize = (entry.metadata as Record<string, unknown> | null)?.size;
          const parsedSize = typeof rawSize === "number" ? rawSize : Number(rawSize ?? 0);
          if (Number.isFinite(parsedSize) && parsedSize > 0) {
            totalBytes += parsedSize;
          }
        }
      }
    }

    return {
      bytes: totalBytes,
      bucketsCount: buckets.length,
      filesCount: totalFiles,
      restricted,
    };
  } catch {
    return { bytes: 0, bucketsCount: 0, filesCount: 0, restricted: true };
  }
}

async function readLocalStorageEstimate(): Promise<{
  usage: number | null;
  quota: number | null;
}> {
  if (typeof navigator === "undefined" || !navigator.storage?.estimate) {
    return { usage: null, quota: null };
  }
  try {
    const estimate = await navigator.storage.estimate();
    const usage =
      typeof estimate.usage === "number" && Number.isFinite(estimate.usage)
        ? estimate.usage
        : null;
    const quota =
      typeof estimate.quota === "number" && Number.isFinite(estimate.quota)
        ? estimate.quota
        : null;
    return { usage, quota };
  } catch {
    return { usage: null, quota: null };
  }
}

async function resolveFullPagesForScan(options: {
  fallbackPages: WorkspacePage[];
  hydratePage?: (pageId: string) => Promise<WorkspacePage | null>;
  isOffline?: boolean;
}): Promise<{ pages: WorkspacePage[]; source: "supabase" | "local" }> {
  const canQueryRemote = isSupabaseConfigured() && !options.isOffline;

  if (canQueryRemote) {
    try {
      const remotePages = await fetchRemotePages(true);
      return { pages: remotePages, source: "supabase" };
    } catch {
      // Fall back to cached / hydrated pages if bulk fetch fails.
    }
  }

  let basePages = options.fallbackPages;
  try {
    const cached = await getCachedPages(true);
    if (cached.length > basePages.length) {
      basePages = cached;
    } else if (cached.length > 0) {
      const cachedMap = new Map(cached.map((p) => [p.id, p]));
      basePages = basePages.map((page) => {
        if (page.content_loaded !== false) return page;
        const cachedMatch = cachedMap.get(page.id);
        return cachedMatch && cachedMatch.content_loaded !== false ? cachedMatch : page;
      });
    }
  } catch {
    // IndexedDB unavailable; keep in-memory pages.
  }

  if (canQueryRemote && options.hydratePage) {
    const hydrated: WorkspacePage[] = [];
    const BATCH_SIZE = 4;
    for (let i = 0; i < basePages.length; i += BATCH_SIZE) {
      const slice = basePages.slice(i, i + BATCH_SIZE);
      const batchResults = await Promise.all(
        slice.map(async (page) => {
          if (page.content_loaded !== false) return page;
          return (await options.hydratePage!(page.id)) ?? page;
        })
      );
      hydrated.push(...batchResults);
    }
    return { pages: hydrated, source: "supabase" };
  }

  return { pages: basePages, source: "local" };
}

/**
 * Computes workspace Database, Supabase Storage bucket, and browser IndexedDB footprint
 * cleanly from client-accessible endpoints without exposing secret keys.
 */
export async function collectWorkspaceStorageStats(options: {
  fallbackPages: WorkspacePage[];
  hydratePage?: (pageId: string) => Promise<WorkspacePage | null>;
  isOffline?: boolean;
}): Promise<WorkspaceStorageStats> {
  const [{ pages, source }, bucketStats, localEstimate] = await Promise.all([
    resolveFullPagesForScan(options),
    isSupabaseConfigured() && !options.isOffline
      ? scanSupabaseStorageUsage()
      : Promise.resolve({ bytes: 0, bucketsCount: 0, filesCount: 0, restricted: false }),
    readLocalStorageEstimate(),
  ]);

  const encoder = new TextEncoder();
  let databaseBytes = 0;
  let folderCount = 0;
  let sectionCount = 0;
  let fileCount = 0;
  let trashCount = 0;
  const activeEntries: LargestPageEntry[] = [];

  for (const page of pages) {
    const bytes = measurePageUtf8Bytes(page, encoder);
    databaseBytes += bytes;

    if (page.deleted_at) {
      trashCount += 1;
      continue;
    }

    if (isSectionPage(page)) {
      sectionCount += 1;
      continue;
    }

    const folder = isFolderPage(page);
    if (folder) {
      folderCount += 1;
      sectionCount += getFolderContentSections(page).length;
    } else {
      fileCount += 1;
    }

    activeEntries.push({
      id: page.id,
      title: page.title,
      icon: page.icon,
      isFolder: folder,
      bytes,
    });
  }

  activeEntries.sort((a, b) => b.bytes - a.bytes);

  const databasePercent = Math.min(
    100,
    (databaseBytes / DATABASE_FREE_LIMIT_BYTES) * 100
  );
  const storagePercent = Math.min(
    100,
    (bucketStats.bytes / STORAGE_FREE_LIMIT_BYTES) * 100
  );

  return {
    scannedAt: new Date().toISOString(),
    source,
    databaseBytes,
    databaseLimitBytes: DATABASE_FREE_LIMIT_BYTES,
    databasePercent,
    storageBytes: bucketStats.bytes,
    storageLimitBytes: STORAGE_FREE_LIMIT_BYTES,
    storagePercent,
    storageBucketsCount: bucketStats.bucketsCount,
    storageFilesCount: bucketStats.filesCount,
    storageRestricted: bucketStats.restricted,
    localCacheBytes: localEstimate.usage,
    localQuotaBytes: localEstimate.quota,
    totalRecords: pages.length,
    folderCount,
    sectionCount,
    fileCount,
    trashCount,
    largestPages: activeEntries.slice(0, 5),
  };
}
