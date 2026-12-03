import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { sanitizeTiptapDocument } from "@/lib/sanitize";
import type { PageMeta, WorkspacePage } from "@/types/workspace";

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

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;

  if (!supabaseInstance) {
    supabaseInstance = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    });
  }
  return supabaseInstance;
}

async function requireAuthenticatedClient(): Promise<SupabaseClient> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error("Koneksi Supabase belum dikonfigurasi.");
  }
  const { data, error } = await client.auth.getSession();
  if (error || !data.session?.access_token) {
    throw new Error("Sesi Admin tidak aktif atau sudah kedaluwarsa. Silakan masuk kembali.");
  }
  return client;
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
  const client = getSupabaseClient();
  if (!client) {
    throw new Error("Koneksi Supabase belum dikonfigurasi pada environment.");
  }

  return withNetworkRetry(async () => {
    let query = client
      .from("pages")
      .select(PAGE_COLUMNS)
      .order("position", { ascending: true })
      .order("created_at", { ascending: true });

    // Strict public-only query filter for non-admin visitors (enforced alongside PostgreSQL RLS).
    if (!includeDrafts) {
      query = query.eq("is_published", true).is("deleted_at", null);
    }

    const req = createTimeoutController();
    try {
      const { data, error } = await query.abortSignal(req.signal);
      if (error) {
        if (req.timedOut()) {
          throw new Error("Koneksi ke database terlalu lambat (timeout).");
        }
        throw new Error(`Gagal memuat halaman dari Database: ${error.message}`);
      }
      return ((data ?? []) as WorkspacePage[]).map((page) => ({
        ...page,
        content_loaded: true,
      }));
    } finally {
      req.cleanup();
    }
  });
}

/**
 * Fetches lightweight page/folder metadata without heavy blocks/content payloads
 * so Home and Folder directory views render immediately.
 */
export async function fetchRemotePageSummaries(
  includeDrafts: boolean
): Promise<WorkspacePage[]> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error("Koneksi Supabase belum dikonfigurasi pada environment.");
  }

  try {
    return await withNetworkRetry(async () => {
      let query = client
        .from("pages")
        .select(PAGE_SUMMARY_COLUMNS)
        .order("position", { ascending: true })
        .order("created_at", { ascending: true });

      if (!includeDrafts) {
        query = query.eq("is_published", true).is("deleted_at", null);
      }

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
      // Defensive fallback if PostgREST JSON path alias is unsupported on an older instance.
      return fetchRemotePages(includeDrafts);
    }
    throw error;
  }
}

export async function fetchRemotePageContent(
  id: string,
  signal?: AbortSignal
): Promise<Pick<WorkspacePage, "id" | "content_md" | "blocks" | "updated_at"> | null> {
  const client = getSupabaseClient();
  if (!client) return null;

  return withNetworkRetry(async () => {
    const req = createTimeoutController(signal);
    try {
      const { data, error } = await client
        .from("pages")
        .select(PAGE_CONTENT_COLUMNS)
        .eq("id", id)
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

export async function createRemotePage(
  page: Omit<WorkspacePage, "created_at" | "updated_at">
): Promise<WorkspacePage> {
  const client = await requireAuthenticatedClient();
  const { content_loaded: _ignored, ...dbFields } = page;
  void _ignored;
  const safePage = {
    ...dbFields,
    blocks: Array.isArray(page.blocks)
      ? page.blocks
      : sanitizeTiptapDocument(page.blocks),
  };

  const { data, error } = await client
    .from("pages")
    .insert(safePage)
    .select(PAGE_COLUMNS)
    .single();

  if (error || !data) {
    throw new Error(`Gagal membuat halaman: ${error?.message ?? "Unknown"}`);
  }

  return { ...(data as WorkspacePage), content_loaded: true };
}

export async function upsertRemotePage(
  page: Omit<WorkspacePage, "created_at" | "updated_at">
): Promise<WorkspacePage> {
  const client = await requireAuthenticatedClient();
  const { content_loaded: _ignored, ...dbFields } = page as WorkspacePage;
  void _ignored;
  const safeBlocks = Array.isArray(page.blocks)
    ? page.blocks
    : sanitizeTiptapDocument(page.blocks);

  const attemptUpsert = async (slugValue: string) =>
    withNetworkRetry(async () => {
      const req = createTimeoutController();
      try {
        return await client
          .from("pages")
          .upsert({ ...dbFields, slug: slugValue, blocks: safeBlocks }, { onConflict: "id" })
          .select(PAGE_COLUMNS)
          .abortSignal(req.signal)
          .single();
      } finally {
        req.cleanup();
      }
    });

  let { data, error } = await attemptUpsert(dbFields.slug);

  // If another page ID already owns this slug, retry once with a collision-safe suffix.
  if (
    error &&
    (error.code === "23505" ||
      error.message.toLowerCase().includes("duplicate") ||
      error.message.toLowerCase().includes("slug"))
  ) {
    const fallbackSlug = `${dbFields.slug.slice(0, 48)}-${dbFields.id.slice(0, 6).toLowerCase()}`;
    ({ data, error } = await attemptUpsert(fallbackSlug));
  }

  if (error || !data) {
    throw new Error(`Gagal memulihkan halaman "${dbFields.title}": ${error?.message ?? "Unknown"}`);
  }

  return { ...(data as WorkspacePage), content_loaded: true };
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
  signal?: AbortSignal
): Promise<WorkspacePage> {
  const client = await requireAuthenticatedClient();
  const safePatch =
    patch.blocks !== undefined && !Array.isArray(patch.blocks)
      ? { ...patch, blocks: sanitizeTiptapDocument(patch.blocks) }
      : patch;

  return withNetworkRetry(async () => {
    const req = createTimeoutController(signal);
    try {
      const { data, error } = await client
        .from("pages")
        .update(safePatch)
        .eq("id", id)
        .select(PAGE_COLUMNS)
        .abortSignal(req.signal)
        .single();

      if (error || !data) {
        if (req.timedOut()) {
          throw new Error("Waktu penyimpanan ke database habis (timeout).");
        }
        if (signal?.aborted || error?.message?.toLowerCase().includes("abort")) {
          const abortErr = new Error("Request dibatalkan.");
          abortErr.name = "AbortError";
          throw abortErr;
        }
        throw new Error(`Gagal memperbarui halaman: ${error?.message ?? "Unknown"}`);
      }

      return { ...(data as WorkspacePage), content_loaded: true };
    } finally {
      req.cleanup();
    }
  }, signal);
}

export async function updateRemotePagesPublishState(
  ids: string[],
  isPublished: boolean
): Promise<Array<Pick<WorkspacePage, "id" | "is_published" | "updated_at">>> {
  if (ids.length === 0) return [];
  const client = await requireAuthenticatedClient();
  const results: Array<Pick<WorkspacePage, "id" | "is_published" | "updated_at">> = [];
  const CHUNK_SIZE = 100;

  for (let i = 0; i < ids.length; i += CHUNK_SIZE) {
    const chunk = ids.slice(i, i + CHUNK_SIZE);
    const updatedRows = await withNetworkRetry(async () => {
      const req = createTimeoutController();
      try {
        const { data, error } = await client
          .from("pages")
          .update({ is_published: isPublished })
          .in("id", chunk)
          .select("id, is_published, updated_at")
          .abortSignal(req.signal);

        if (error) {
          if (req.timedOut()) {
            throw new Error("Waktu pembaruan status visibilitas habis (timeout).");
          }
          throw new Error(`Gagal memperbarui visibilitas folder: ${error.message}`);
        }
        return (data ?? []) as Array<
          Pick<WorkspacePage, "id" | "is_published" | "updated_at">
        >;
      } finally {
        req.cleanup();
      }
    });
    results.push(...updatedRows);
  }

  return results;
}

export async function deleteRemotePagePermanently(id: string): Promise<void> {
  const client = await requireAuthenticatedClient();
  await withNetworkRetry(async () => {
    const req = createTimeoutController();
    try {
      const { error } = await client
        .from("pages")
        .delete()
        .eq("id", id)
        .abortSignal(req.signal);
      if (error) {
        if (req.timedOut()) {
          throw new Error("Waktu penghapusan halaman habis (timeout).");
        }
        throw new Error(`Gagal menghapus halaman permanen: ${error.message}`);
      }
    } finally {
      req.cleanup();
    }
  });
}
