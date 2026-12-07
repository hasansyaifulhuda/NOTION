import type { SupabaseClient } from "@supabase/supabase-js";
import { migratePageSchema } from "@/lib/schemaMigration";
import {
  sanitizeEditorBlocksArray,
  sanitizeTiptapDocument,
} from "@/lib/sanitize";
import type { PageMeta, PageVisibilityMode, WorkspacePage } from "@/types/workspace";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

const PAGE_COLUMNS =
  "id, parent_id, slug, title, icon, cover_url, content_md, blocks, position, is_published, deleted_at, created_at, updated_at";
const PAGE_SUMMARY_COLUMNS =
  "id, parent_id, slug, title, icon, cover_url, position, is_published, deleted_at, created_at, updated_at, meta:blocks->meta";
const PAGE_CONTENT_COLUMNS = "id, content_md, blocks, updated_at";
const REQUEST_TIMEOUT_MS = 15_000;
const RETRY_DELAYS_MS = [400, 900];

interface PageSummaryRow {
  id: string;
  parent_id: string | null;
  slug: string;
  title: string;
  icon: string | null;
  cover_url: string | null;
  position: number;
  is_published: boolean;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
  meta?: PageMeta | null;
}

function createTimeoutController(externalSignal?: AbortSignal): {
  signal: AbortSignal;
  timedOut: () => boolean;
  cleanup: () => void;
} {
  const controller = new AbortController();
  let didTimeout = false;

  const timer = globalThis.setTimeout(() => {
    didTimeout = true;
    controller.abort();
  }, REQUEST_TIMEOUT_MS);

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    timedOut: () => didTimeout,
    cleanup: () => {
      globalThis.clearTimeout(timer);
      if (externalSignal) {
        externalSignal.removeEventListener("abort", onExternalAbort);
      }
    },
  };
}

function isTransientNetworkError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  if (error.name === "AbortError") return false;
  const msg = error.message.toLowerCase();
  return (
    msg.includes("timeout") ||
    msg.includes("failed to fetch") ||
    msg.includes("fetch failed") ||
    msg.includes("network") ||
    msg.includes("load failed") ||
    msg.includes("502") ||
    msg.includes("503") ||
    msg.includes("504") ||
    msg.includes("bad gateway") ||
    msg.includes("service unavailable")
  );
}

function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      const err = new Error("Request dibatalkan.");
      err.name = "AbortError";
      reject(err);
      return;
    }
    const timer = globalThis.setTimeout(() => {
      if (signal) signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      globalThis.clearTimeout(timer);
      const err = new Error("Request dibatalkan.");
      err.name = "AbortError";
      reject(err);
    };
    if (signal) {
      signal.addEventListener("abort", onAbort, { once: true });
    }
  });
}

async function withNetworkRetry<T>(
  operation: () => Promise<T>,
  externalSignal?: AbortSignal
): Promise<T> {
  let attempt = 0;
  for (;;) {
    try {
      return await operation();
    } catch (error) {
      const delay = RETRY_DELAYS_MS[attempt];
      if (
        delay === undefined ||
        externalSignal?.aborted ||
        !isTransientNetworkError(error)
      ) {
        throw error;
      }
      attempt += 1;
      await sleepWithAbort(delay, externalSignal);
    }
  }
}

function summaryRowToWorkspacePage(row: PageSummaryRow): WorkspacePage {
  const safeMeta =
    row.meta && typeof row.meta === "object" && !Array.isArray(row.meta)
      ? row.meta
      : undefined;
  return {
    id: row.id,
    parent_id: row.parent_id,
    slug: row.slug,
    title: row.title,
    icon: row.icon,
    cover_url: row.cover_url,
    content_md: "",
    blocks: safeMeta
      ? { type: "doc", content: [], blocks: [], meta: safeMeta }
      : { type: "doc", content: [], blocks: [] },
    position: row.position,
    is_published: row.is_published,
    deleted_at: row.deleted_at,
    created_at: row.created_at,
    updated_at: row.updated_at,
    content_loaded: false,
  };
}

let supabaseInstance: SupabaseClient | null = null;

export function isSupabaseConfigured(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
}

/**
 * Lazy-loaded anonymous read-only client used only as fallback if the Edge-cached
 * `/api/public/pages` endpoint is unreachable. Keeps `@supabase/supabase-js` out of `/` initial JS.
 */
async function loadSupabaseClient(): Promise<SupabaseClient | null> {
  if (!isSupabaseConfigured()) return null;

  if (!supabaseInstance) {
    const { createClient } = await import("@supabase/supabase-js");
    supabaseInstance = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
  }
  return supabaseInstance;
}

async function fetchPublicPagesEndpoint<T>(
  url: string,
  signal?: AbortSignal
): Promise<{ status: number; data: T | null }> {
  const req = createTimeoutController(signal);
  try {
    const response = await fetch(url, {
      method: "GET",
      credentials: "omit",
      signal: req.signal,
    });
    if (response.status === 404) {
      return { status: 404, data: null };
    }
    if (!response.ok) {
      throw new Error(`HTTP_${response.status}`);
    }
    const payload = (await response.json()) as T;
    return { status: response.status, data: payload };
  } finally {
    req.cleanup();
  }
}

function notifyAuthExpired(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("cloudnote:auth-expired"));
  }
}

export class SyncConflictError extends Error {
  serverPage: WorkspacePage;
  status = 409;
  constructor(message: string, serverPage: WorkspacePage) {
    super(message);
    this.name = "SyncConflictError";
    this.serverPage = serverPage;
  }
}

async function callAdminPagesApi<T>(
  method: "GET" | "POST",
  urlOrBody: string | Record<string, unknown>,
  signal?: AbortSignal
): Promise<T> {
  return withNetworkRetry(async () => {
    const req = createTimeoutController(signal);
    try {
      const response =
        method === "GET"
          ? await fetch(urlOrBody as string, {
              method: "GET",
              credentials: "same-origin",
              cache: "no-store",
              signal: req.signal,
            })
          : await fetch("/api/pages", {
              method: "POST",
              credentials: "same-origin",
              cache: "no-store",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(urlOrBody),
              signal: req.signal,
            });

      const payload = (await response.json().catch(() => ({}))) as T & {
        error?: string;
        conflict?: boolean;
        serverPage?: WorkspacePage;
      };

      if (response.status === 401) {
        notifyAuthExpired();
        throw new Error(
          payload.error ||
            "Sesi Admin tidak aktif atau sudah kedaluwarsa. Silakan masuk kembali."
        );
      }

      if (response.status === 409 && payload.conflict && payload.serverPage) {
        throw new SyncConflictError(
          payload.error ||
            "Konflik sinkronisasi: halaman telah diperbarui dari perangkat lain.",
          payload.serverPage
        );
      }

      if (!response.ok) {
        throw new Error(
          payload.error || `Permintaan server gagal (HTTP ${response.status}).`
        );
      }

      return payload;
    } catch (error) {
      if (req.timedOut()) {
        throw new Error("Koneksi ke server terlalu lambat (timeout).");
      }
      if (
        signal?.aborted ||
        (error instanceof Error && error.name === "AbortError")
      ) {
        const abortErr = new Error("Request dibatalkan.");
        abortErr.name = "AbortError";
        throw abortErr;
      }
      throw error;
    } finally {
      req.cleanup();
    }
  }, signal);
}

export function buildSlug(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const suffix = Math.random().toString(36).slice(2, 6);
  return `${base || "halaman"}-${suffix}`;
}

export async function fetchRemotePages(
  includeDrafts: boolean
): Promise<WorkspacePage[]> {
  if (!isSupabaseConfigured()) {
    throw new Error("Koneksi Supabase belum dikonfigurasi pada environment.");
  }

  if (includeDrafts) {
    const data = await callAdminPagesApi<{ pages: WorkspacePage[] }>(
      "GET",
      "/api/pages?mode=all"
    );
    return (data.pages ?? []).map(migratePageSchema);
  }

  const client = await loadSupabaseClient();
  if (!client) {
    throw new Error("Koneksi Supabase belum dikonfigurasi pada environment.");
  }

  return withNetworkRetry(async () => {
    const query = client
      .from("pages")
      .select(PAGE_COLUMNS)
      .eq("is_published", true)
      .is("deleted_at", null)
      .order("position", { ascending: true })
      .order("created_at", { ascending: true });

    const req = createTimeoutController();
    try {
      const { data, error } = await query.abortSignal(req.signal);
      if (error) {
        if (req.timedOut()) {
          throw new Error("Koneksi ke database terlalu lambat (timeout).");
        }
        throw new Error(`Gagal memuat halaman dari Database: ${error.message}`);
      }
      return ((data ?? []) as WorkspacePage[]).map((page) =>
        migratePageSchema({
          ...page,
          content_loaded: true,
        })
      );
    } finally {
      req.cleanup();
    }
  });
}

/**
 * Fetches lightweight page/folder metadata without heavy blocks/content payloads
 * so Home and Folder directory views render immediately.
 * Guest reads hit Edge-cached `/api/public/pages` first to reduce DB load.
 */
export async function fetchRemotePageSummaries(
  includeDrafts: boolean
): Promise<WorkspacePage[]> {
  if (!isSupabaseConfigured()) {
    throw new Error("Koneksi Supabase belum dikonfigurasi pada environment.");
  }

  if (includeDrafts) {
    const data = await callAdminPagesApi<{ pages: WorkspacePage[] }>(
      "GET",
      "/api/pages?mode=summaries"
    );
    return (data.pages ?? []).map(migratePageSchema);
  }

  try {
    const edge = await withNetworkRetry(() =>
      fetchPublicPagesEndpoint<{ pages?: WorkspacePage[] }>(
        "/api/public/pages?mode=summaries"
      )
    );
    if (edge.data?.pages) {
      return edge.data.pages;
    }
  } catch {
    // Fall back to direct anonymous Supabase query when Edge API is unavailable.
  }

  const client = await loadSupabaseClient();
  if (!client) {
    throw new Error("Koneksi Supabase belum dikonfigurasi pada environment.");
  }

  try {
    return await withNetworkRetry(async () => {
      const query = client
        .from("pages")
        .select(PAGE_SUMMARY_COLUMNS)
        .eq("is_published", true)
        .is("deleted_at", null)
        .order("position", { ascending: true })
        .order("created_at", { ascending: true });

      const req = createTimeoutController();
      try {
        const { data, error } = await query.abortSignal(req.signal);
        if (error) {
          if (req.timedOut()) {
            throw new Error("Koneksi ke database terlalu lambat (timeout).");
          }
          throw new Error(`SUMMARY_QUERY_ERROR:${error.message}`);
        }
        return ((data ?? []) as unknown as PageSummaryRow[]).map(
          summaryRowToWorkspacePage
        );
      } finally {
        req.cleanup();
      }
    });
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.startsWith("SUMMARY_QUERY_ERROR:")
    ) {
      return fetchRemotePages(includeDrafts);
    }
    throw error;
  }
}

export async function fetchRemotePageContent(
  id: string,
  signal?: AbortSignal,
  includeDrafts = false
): Promise<Pick<WorkspacePage, "id" | "content_md" | "blocks" | "updated_at"> | null> {
  if (!isSupabaseConfigured()) return null;

  if (includeDrafts) {
    const data = await callAdminPagesApi<{
      page: Pick<WorkspacePage, "id" | "content_md" | "blocks" | "updated_at"> | null;
    }>("GET", `/api/pages?mode=content&id=${encodeURIComponent(id)}`, signal);
    return data.page ?? null;
  }

  try {
    const edge = await withNetworkRetry(
      () =>
        fetchPublicPagesEndpoint<{
          page?: Pick<WorkspacePage, "id" | "content_md" | "blocks" | "updated_at"> | null;
        }>(`/api/public/pages?id=${encodeURIComponent(id)}`, signal),
      signal
    );
    if (edge.status === 404) return null;
    if (edge.data?.page) {
      return {
        id: edge.data.page.id,
        content_md:
          typeof edge.data.page.content_md === "string"
            ? edge.data.page.content_md
            : "",
        blocks: edge.data.page.blocks,
        updated_at: edge.data.page.updated_at,
      };
    }
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw error;
    }
    // Fall back to direct anonymous Supabase query below.
  }

  const client = await loadSupabaseClient();
  if (!client) return null;

  return withNetworkRetry(async () => {
    const req = createTimeoutController(signal);
    try {
      const { data, error } = await client
        .from("pages")
        .select(PAGE_CONTENT_COLUMNS)
        .eq("id", id)
        .eq("is_published", true)
        .is("deleted_at", null)
        .abortSignal(req.signal)
        .maybeSingle();

      if (error) {
        if (req.timedOut()) {
          throw new Error("Waktu memuat isi halaman habis (timeout).");
        }
        if (signal?.aborted || error.message.toLowerCase().includes("abort")) {
          const abortErr = new Error("Request dibatalkan.");
          abortErr.name = "AbortError";
          throw abortErr;
        }
        throw new Error(`Gagal memuat isi halaman: ${error.message}`);
      }

      if (!data) return null;
      const row = data as Pick<WorkspacePage, "id" | "content_md" | "blocks" | "updated_at">;
      return {
        ...row,
        content_md: typeof row.content_md === "string" ? row.content_md : "",
      };
    } finally {
      req.cleanup();
    }
  }, signal);
}

export async function fetchRemoteStorageUsage(): Promise<{
  bytes: number;
  bucketsCount: number;
  filesCount: number;
  restricted: boolean;
}> {
  return callAdminPagesApi("GET", "/api/pages?mode=storage-stats");
}

export async function createRemotePage(
  page: Omit<WorkspacePage, "created_at" | "updated_at">
): Promise<WorkspacePage> {
  const { content_loaded: _ignored, ...dbFields } = page;
  void _ignored;
  const safePage = {
    ...dbFields,
    blocks: Array.isArray(page.blocks)
      ? page.blocks
      : sanitizeTiptapDocument(page.blocks),
  };

  const result = await callAdminPagesApi<{ page: WorkspacePage }>("POST", {
    action: "create",
    page: safePage,
  });
  return result.page;
}

export async function upsertRemotePage(
  page: Omit<WorkspacePage, "created_at" | "updated_at">
): Promise<WorkspacePage> {
  const { content_loaded: _ignored, ...dbFields } = page as WorkspacePage;
  void _ignored;
  const safePage = {
    ...dbFields,
    blocks: Array.isArray(page.blocks)
      ? page.blocks
      : sanitizeTiptapDocument(page.blocks),
  };

  const result = await callAdminPagesApi<{ page: WorkspacePage }>("POST", {
    action: "upsert",
    page: safePage,
  });
  return result.page;
}

export async function updateRemotePage(
  id: string,
  patch: Partial<
    Pick<
      WorkspacePage,
      | "parent_id"
      | "title"
      | "icon"
      | "cover_url"
      | "content_md"
      | "blocks"
      | "position"
      | "is_published"
      | "deleted_at"
    >
  >,
  signal?: AbortSignal,
  options?: { expectedUpdatedAt?: string }
): Promise<WorkspacePage> {
  const safePatch =
    patch.blocks !== undefined
      ? {
          ...patch,
          blocks: Array.isArray(patch.blocks)
            ? sanitizeEditorBlocksArray(patch.blocks)
            : sanitizeTiptapDocument(patch.blocks),
        }
      : patch;

  const result = await callAdminPagesApi<{ page: WorkspacePage }>(
    "POST",
    {
      action: "update",
      id,
      patch: safePatch,
      ...(options?.expectedUpdatedAt
        ? { expected_updated_at: options.expectedUpdatedAt }
        : {}),
    },
    signal
  );
  return result.page;
}

export async function updateRemotePagesPublishState(
  ids: string[],
  isPublished: boolean
): Promise<Array<Pick<WorkspacePage, "id" | "is_published" | "updated_at">>> {
  if (ids.length === 0) return [];
  const result = await callAdminPagesApi<{
    rows: Array<Pick<WorkspacePage, "id" | "is_published" | "updated_at">>;
  }>("POST", {
    action: "publish_batch",
    ids,
    isPublished,
  });
  return result.rows ?? [];
}

export async function setRemotePagesVisibility(
  ids: string[],
  visibility: PageVisibilityMode,
  options?: { pin?: string; keepExistingPin?: boolean }
): Promise<
  Array<Pick<WorkspacePage, "id" | "is_published" | "blocks" | "updated_at">>
> {
  if (ids.length === 0) return [];
  const result = await callAdminPagesApi<{
    rows: Array<
      Pick<WorkspacePage, "id" | "is_published" | "blocks" | "updated_at">
    >;
  }>("POST", {
    action: "set_visibility",
    ids,
    visibility,
    ...(options?.pin ? { pin: options.pin } : {}),
    ...(options?.keepExistingPin ? { keepExistingPin: true } : {}),
  });
  return result.rows ?? [];
}

export interface PinLookupResult {
  exists: boolean;
  unlocked: boolean;
  targetPageId?: string;
  lockedRoot?: {
    id: string;
    slug: string;
    title: string;
    icon: string | null;
    isFolder: boolean;
  };
  pages?: WorkspacePage[];
  error?: string;
}

export async function checkRemotePinPageAccess(params: {
  slug?: string;
  id?: string;
}): Promise<PinLookupResult> {
  const query = new URLSearchParams();
  if (params.slug) query.set("slug", params.slug);
  if (params.id) query.set("id", params.id);
  const response = await fetch(`/api/pages/pin?${query.toString()}`, {
    method: "GET",
    credentials: "same-origin",
    cache: "no-store",
  });
  const payload = (await response.json().catch(() => ({}))) as PinLookupResult;
  return {
    exists: Boolean(payload.exists),
    unlocked: Boolean(payload.unlocked),
    targetPageId: payload.targetPageId,
    lockedRoot: payload.lockedRoot,
    pages: payload.pages,
    error: payload.error,
  };
}

export async function verifyRemotePinUnlock(params: {
  slug?: string;
  pageId?: string;
  pin: string;
}): Promise<{ unlocked: boolean; targetPageId?: string; pages: WorkspacePage[] }> {
  const response = await fetch("/api/pages/pin", {
    method: "POST",
    credentials: "same-origin",
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  const payload = (await response.json().catch(() => ({}))) as {
    unlocked?: boolean;
    targetPageId?: string;
    pages?: WorkspacePage[];
    error?: string;
  };
  if (!response.ok || !payload.unlocked) {
    throw new Error(payload.error || "Gagal memverifikasi PIN halaman.");
  }
  return {
    unlocked: true,
    targetPageId: payload.targetPageId,
    pages: payload.pages ?? [],
  };
}

export async function clearRemotePinUnlockSession(): Promise<void> {
  await fetch("/api/pages/pin", {
    method: "DELETE",
    credentials: "same-origin",
    cache: "no-store",
  }).catch(() => {
    // Ignore network errors while clearing local PIN session.
  });
}

export async function deleteRemotePagePermanently(id: string): Promise<void> {
  await callAdminPagesApi<{ ok: boolean }>("POST", {
    action: "delete",
    id,
  });
}
