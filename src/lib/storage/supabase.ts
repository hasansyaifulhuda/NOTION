import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { sanitizeTiptapDocument } from "@/lib/sanitize";
import type { WorkspacePage } from "@/types/workspace";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

const PAGE_COLUMNS =
  "id, parent_id, slug, title, icon, cover_url, content_md, blocks, position, is_published, deleted_at, created_at, updated_at";
const REQUEST_TIMEOUT_MS = 15_000;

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
    return (data ?? []) as WorkspacePage[];
  } finally {
    req.cleanup();
  }
}

export async function createRemotePage(
  page: Omit<WorkspacePage, "created_at" | "updated_at">
): Promise<WorkspacePage> {
  const client = await requireAuthenticatedClient();
  const safePage = {
    ...page,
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

  return data as WorkspacePage;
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

    return data as WorkspacePage;
  } finally {
    req.cleanup();
  }
}

export async function deleteRemotePagePermanently(id: string): Promise<void> {
  const client = await requireAuthenticatedClient();
  const { error } = await client.from("pages").delete().eq("id", id);
  if (error) {
    throw new Error(`Gagal menghapus halaman permanen: ${error.message}`);
  }
}
