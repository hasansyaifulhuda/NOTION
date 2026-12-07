import { getPageVisibility, isPageAccessibleToRole } from "@/lib/pageHierarchy";
import {
  sanitizeEditorBlocksArray,
  sanitizeTiptapDocument,
} from "@/lib/sanitize";
import {
  createServerSupabaseClient,
  getServerSupabaseConfig,
} from "@/lib/server/session";
import type { PageMeta, TiptapDocument, WorkspacePage } from "@/types/workspace";

const PAGE_SUMMARY_COLUMNS =
  "id, parent_id, slug, title, icon, cover_url, position, is_published, deleted_at, created_at, updated_at, meta:blocks->meta";
const PAGE_FALLBACK_COLUMNS =
  "id, parent_id, slug, title, icon, cover_url, blocks, position, is_published, deleted_at, created_at, updated_at";
const PAGE_CONTENT_COLUMNS = "id, content_md, blocks, updated_at";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface RawPublicSummaryRow {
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
  blocks?: TiptapDocument | null;
}

function sanitizePublicMeta(rawMeta: unknown): PageMeta | undefined {
  if (!rawMeta || typeof rawMeta !== "object" || Array.isArray(rawMeta)) {
    return undefined;
  }
  const source = rawMeta as Record<string, unknown>;
  const cleaned: PageMeta = {};
  if (typeof source.view_mode === "string") {
    cleaned.view_mode = source.view_mode as PageMeta["view_mode"];
  }
  if (typeof source.kanban_status === "string") {
    cleaned.kanban_status = source.kanban_status as PageMeta["kanban_status"];
  }
  if (typeof source.difficulty === "string") {
    cleaned.difficulty = source.difficulty as PageMeta["difficulty"];
  }
  if (typeof source.is_section === "boolean") cleaned.is_section = source.is_section;
  if (typeof source.is_folder === "boolean") cleaned.is_folder = source.is_folder;
  if (typeof source.section_id === "string") cleaned.section_id = source.section_id;
  if (typeof source.group_section_id === "string") {
    cleaned.group_section_id = source.group_section_id;
  }
  if (Array.isArray(source.content_sections)) {
    cleaned.content_sections = source.content_sections as PageMeta["content_sections"];
  }
  cleaned.visibility = "public";
  cleaned.is_public = true;
  cleaned.has_pin = false;
  return cleaned;
}

function toSummaryPage(row: RawPublicSummaryRow): WorkspacePage {
  const rawMeta =
    row.meta ??
    (row.blocks && typeof row.blocks === "object" && !Array.isArray(row.blocks)
      ? row.blocks.meta
      : undefined);
  const safeMeta = sanitizePublicMeta(rawMeta);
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
    is_published: Boolean(row.is_published),
    deleted_at: null,
    created_at: row.created_at,
    updated_at: row.updated_at,
    content_loaded: false,
  };
}

function sanitizePublicBlocks(rawBlocks: unknown, fallbackMeta?: PageMeta): TiptapDocument {
  const doc = Array.isArray(rawBlocks)
    ? {
        type: "doc" as const,
        content: [],
        blocks: sanitizeEditorBlocksArray(rawBlocks),
      }
    : sanitizeTiptapDocument(rawBlocks);
  const safeMeta = sanitizePublicMeta(doc.meta ?? fallbackMeta);
  return safeMeta ? { ...doc, meta: safeMeta } : doc;
}

function filterStrictlyPublicPages(rows: RawPublicSummaryRow[]): WorkspacePage[] {
  const preFiltered = rows.filter((row) => {
    if (row.deleted_at) return false;
    if (!row.is_published) return false;
    const rawMeta =
      row.meta ??
      (row.blocks && typeof row.blocks === "object" && !Array.isArray(row.blocks)
        ? row.blocks.meta
        : undefined);
    const probe = {
      is_published: row.is_published,
      deleted_at: row.deleted_at,
      blocks: rawMeta ? { type: "doc" as const, content: [], meta: rawMeta } : null,
    } as unknown as WorkspacePage;
    return getPageVisibility(probe) === "public";
  });

  const normalized = preFiltered.map(toSummaryPage);
  const normalizedById = new Map(normalized.map((item) => [item.id, item]));
  return normalized.filter((page) =>
    isPageAccessibleToRole(page, normalizedById, "guest")
  );
}

async function fetchPublicRows(timeoutMs: number): Promise<RawPublicSummaryRow[]> {
  const { url, anonKey } = getServerSupabaseConfig();
  if (!url || !anonKey) return [];

  const supabase = createServerSupabaseClient();
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const { data, error } = await supabase
      .from("pages")
      .select(PAGE_SUMMARY_COLUMNS)
      .eq("is_published", true)
      .is("deleted_at", null)
      .order("position", { ascending: true })
      .order("created_at", { ascending: true })
      .abortSignal(controller.signal);

    if (!error && Array.isArray(data)) {
      return data as unknown as RawPublicSummaryRow[];
    }

    // Fallback when JSON path alias meta:blocks->meta is unavailable.
    const fallback = await supabase
      .from("pages")
      .select(PAGE_FALLBACK_COLUMNS)
      .eq("is_published", true)
      .is("deleted_at", null)
      .order("position", { ascending: true })
      .order("created_at", { ascending: true })
      .abortSignal(controller.signal);

    if (!fallback.error && Array.isArray(fallback.data)) {
      return fallback.data as unknown as RawPublicSummaryRow[];
    }
    return [];
  } catch {
    return [];
  } finally {
    globalThis.clearTimeout(timer);
  }
}

export async function loadPublicPageSummaries(
  timeoutMs = 5000
): Promise<WorkspacePage[]> {
  const rows = await fetchPublicRows(timeoutMs);
  return filterStrictlyPublicPages(rows);
}

export async function loadPublicPageByKey(params: {
  id?: string | null;
  slug?: string | null;
  timeoutMs?: number;
}): Promise<WorkspacePage | null> {
  const timeoutMs = params.timeoutMs ?? 5000;
  const cleanId = params.id?.trim() || "";
  const cleanSlug = params.slug?.trim() || "";
  if (!cleanId && !cleanSlug) return null;
  if (cleanId && !UUID_REGEX.test(cleanId)) return null;

  const publicSummaries = await loadPublicPageSummaries(timeoutMs);
  const summary = publicSummaries.find((p) =>
    cleanId ? p.id === cleanId : p.slug === cleanSlug
  );
  if (!summary) return null;

  const { url, anonKey } = getServerSupabaseConfig();
  if (!url || !anonKey) return null;

  const supabase = createServerSupabaseClient();
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const { data, error } = await supabase
      .from("pages")
      .select(PAGE_CONTENT_COLUMNS)
      .eq("id", summary.id)
      .eq("is_published", true)
      .is("deleted_at", null)
      .abortSignal(controller.signal)
      .maybeSingle();

    if (error || !data) return null;
    const row = data as Pick<WorkspacePage, "id" | "content_md" | "blocks" | "updated_at">;
    const summaryMeta =
      summary.blocks && !Array.isArray(summary.blocks)
        ? summary.blocks.meta
        : undefined;
    const sanitizedBlocks = sanitizePublicBlocks(row.blocks, summaryMeta);
    return {
      ...summary,
      content_md: typeof row.content_md === "string" ? row.content_md : "",
      blocks: sanitizedBlocks,
      updated_at: row.updated_at || summary.updated_at,
      content_loaded: true,
    };
  } catch {
    return null;
  } finally {
    globalThis.clearTimeout(timer);
  }
}
