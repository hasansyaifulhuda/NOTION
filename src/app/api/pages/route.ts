import { NextResponse } from "next/server";
import {
  isValidSlug,
  sanitizeEditorBlocksArray,
  sanitizeTiptapDocument,
} from "@/lib/sanitize";
import { hashNumericPin, isValidNumericPin } from "@/lib/server/pin";
import {
  ADMIN_SESSION_COOKIE,
  buildAdminCookieOptions,
  buildClearedCookieOptions,
  getServerSupabaseConfig,
  getVerifiedAdminContext,
  isSameOriginRequest,
} from "@/lib/server/session";
import type { PageMeta, PageVisibilityMode, WorkspacePage } from "@/types/workspace";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PAGE_COLUMNS =
  "id, parent_id, slug, title, icon, cover_url, content_md, blocks, position, is_published, deleted_at, created_at, updated_at";
const PAGE_SUMMARY_COLUMNS =
  "id, parent_id, slug, title, icon, cover_url, position, is_published, deleted_at, created_at, updated_at, meta:blocks->meta";
const PAGE_CONTENT_COLUMNS = "id, content_md, blocks, updated_at";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

function attachRefreshedCookie(
  response: NextResponse,
  request: Request,
  refreshed: string | null
): NextResponse {
  if (refreshed) {
    response.cookies.set(
      ADMIN_SESSION_COOKIE,
      refreshed,
      buildAdminCookieOptions(request)
    );
  }
  return response;
}

function unauthorizedResponse(request: Request): NextResponse {
  const response = NextResponse.json(
    { error: "Sesi Admin tidak aktif atau sudah kedaluwarsa. Silakan masuk kembali." },
    { status: 401, headers: { "Cache-Control": "no-store" } }
  );
  response.cookies.set(
    ADMIN_SESSION_COOKIE,
    "",
    buildClearedCookieOptions(request)
  );
  return response;
}

function sanitizeIncomingBlocks(blocks: unknown) {
  return Array.isArray(blocks)
    ? sanitizeEditorBlocksArray(blocks)
    : sanitizeTiptapDocument(blocks);
}

export async function GET(request: Request) {
  const ctx = await getVerifiedAdminContext();
  if (!ctx) return unauthorizedResponse(request);

  const { searchParams } = new URL(request.url);
  const mode = searchParams.get("mode") || "summaries";

  if (mode === "all") {
    const { data, error } = await ctx.supabase
      .from("pages")
      .select(PAGE_COLUMNS)
      .order("position", { ascending: true })
      .order("created_at", { ascending: true });

    if (error) {
      return NextResponse.json(
        { error: `Gagal memuat halaman dari Database: ${error.message}` },
        { status: 500, headers: { "Cache-Control": "no-store" } }
      );
    }

    const pages = ((data ?? []) as WorkspacePage[]).map((p) => ({
      ...p,
      content_loaded: true,
    }));
    return attachRefreshedCookie(
      NextResponse.json({ pages }, { headers: { "Cache-Control": "no-store" } }),
      request,
      ctx.refreshedSealedCookie
    );
  }

  if (mode === "content") {
    const id = searchParams.get("id")?.trim() ?? "";
    if (!UUID_REGEX.test(id)) {
      return NextResponse.json(
        { error: "ID halaman tidak valid." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const { data, error } = await ctx.supabase
      .from("pages")
      .select(PAGE_CONTENT_COLUMNS)
      .eq("id", id)
      .maybeSingle();

    if (error) {
      return NextResponse.json(
        { error: `Gagal memuat isi halaman: ${error.message}` },
        { status: 500, headers: { "Cache-Control": "no-store" } }
      );
    }

    const row = data as Pick<
      WorkspacePage,
      "id" | "content_md" | "blocks" | "updated_at"
    > | null;

    return attachRefreshedCookie(
      NextResponse.json(
        {
          page: row
            ? {
                ...row,
                content_md: typeof row.content_md === "string" ? row.content_md : "",
              }
            : null,
        },
        { headers: { "Cache-Control": "no-store" } }
      ),
      request,
      ctx.refreshedSealedCookie
    );
  }

  if (mode === "storage-stats") {
    try {
      const { data: buckets, error: bucketError } =
        await ctx.supabase.storage.listBuckets();
      if (bucketError || !buckets) {
        return attachRefreshedCookie(
          NextResponse.json(
            { bytes: 0, bucketsCount: 0, filesCount: 0, restricted: true },
            { headers: { "Cache-Control": "no-store" } }
          ),
          request,
          ctx.refreshedSealedCookie
        );
      }

      let totalBytes = 0;
      let totalFiles = 0;
      let restricted = false;

      for (const bucket of buckets) {
        const prefixQueue: string[] = [""];
        const visitedPrefixes = new Set<string>();
        while (prefixQueue.length > 0 && visitedPrefixes.size < 40) {
          const prefix = prefixQueue.shift()!;
          if (visitedPrefixes.has(prefix)) continue;
          visitedPrefixes.add(prefix);

          const { data: entries, error: listError } = await ctx.supabase.storage
            .from(bucket.name)
            .list(prefix, { limit: 1000 });
          if (listError) {
            restricted = true;
            break;
          }
          for (const entry of entries ?? []) {
            if (!entry.name) continue;
            if (entry.id === null) {
              const nextPrefix = `${prefix}${entry.name}/`;
              if (!visitedPrefixes.has(nextPrefix)) {
                prefixQueue.push(nextPrefix);
              }
              continue;
            }
            totalFiles += 1;
            const rawSize = (entry.metadata as Record<string, unknown> | null)
              ?.size;
            const parsedSize =
              typeof rawSize === "number" ? rawSize : Number(rawSize ?? 0);
            if (Number.isFinite(parsedSize) && parsedSize > 0) {
              totalBytes += parsedSize;
            }
          }
        }
      }

      return attachRefreshedCookie(
        NextResponse.json(
          {
            bytes: totalBytes,
            bucketsCount: buckets.length,
            filesCount: totalFiles,
            restricted,
          },
          { headers: { "Cache-Control": "no-store" } }
        ),
        request,
        ctx.refreshedSealedCookie
      );
    } catch {
      return attachRefreshedCookie(
        NextResponse.json(
          { bytes: 0, bucketsCount: 0, filesCount: 0, restricted: true },
          { headers: { "Cache-Control": "no-store" } }
        ),
        request,
        ctx.refreshedSealedCookie
      );
    }
  }

  // Default: lightweight summaries
  const { data: summaryData, error: summaryError } = await ctx.supabase
    .from("pages")
    .select(PAGE_SUMMARY_COLUMNS)
    .order("position", { ascending: true })
    .order("created_at", { ascending: true });

  if (!summaryError) {
    const pages = ((summaryData ?? []) as unknown as PageSummaryRow[]).map(
      summaryRowToWorkspacePage
    );
    return attachRefreshedCookie(
      NextResponse.json({ pages }, { headers: { "Cache-Control": "no-store" } }),
      request,
      ctx.refreshedSealedCookie
    );
  }

  // Fallback to full select if JSON path alias is unsupported.
  const { data: fullData, error: fullError } = await ctx.supabase
    .from("pages")
    .select(PAGE_COLUMNS)
    .order("position", { ascending: true })
    .order("created_at", { ascending: true });

  if (fullError) {
    return NextResponse.json(
      { error: `Gagal memuat halaman dari Database: ${fullError.message}` },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }

  const fallbackPages = ((fullData ?? []) as WorkspacePage[]).map((p) => ({
    ...p,
    content_loaded: true,
  }));
  return attachRefreshedCookie(
    NextResponse.json(
      { pages: fallbackPages },
      { headers: { "Cache-Control": "no-store" } }
    ),
    request,
    ctx.refreshedSealedCookie
  );
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json(
      { error: "Permintaan lintas-origin ditolak." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  const ctx = await getVerifiedAdminContext();
  if (!ctx) return unauthorizedResponse(request);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Payload permintaan tidak valid." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const payload =
    body && typeof body === "object" && !Array.isArray(body)
      ? (body as Record<string, unknown>)
      : {};
  const action = typeof payload.action === "string" ? payload.action : "";

  if (action === "create") {
    const rawPage =
      payload.page && typeof payload.page === "object" && !Array.isArray(payload.page)
        ? (payload.page as Record<string, unknown>)
        : null;
    if (!rawPage) {
      return NextResponse.json(
        { error: "Data halaman baru tidak lengkap." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const id = typeof rawPage.id === "string" ? rawPage.id.trim() : "";
    const slug = typeof rawPage.slug === "string" ? rawPage.slug.trim() : "";
    const title = typeof rawPage.title === "string" ? rawPage.title : "";
    if (!UUID_REGEX.test(id) || !isValidSlug(slug)) {
      return NextResponse.json(
        { error: "ID atau slug halaman tidak valid." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const isPublished = Boolean(rawPage.is_published);
    const sanitizedBlocks = sanitizeIncomingBlocks(rawPage.blocks);
    const derivedVis =
      !Array.isArray(sanitizedBlocks) &&
      (sanitizedBlocks.meta?.visibility === "public" ||
        sanitizedBlocks.meta?.visibility === "private" ||
        sanitizedBlocks.meta?.visibility === "pin")
        ? sanitizedBlocks.meta.visibility
        : isPublished
          ? "public"
          : "private";

    const insertRow = {
      id,
      parent_id:
        typeof rawPage.parent_id === "string" && UUID_REGEX.test(rawPage.parent_id)
          ? rawPage.parent_id
          : null,
      slug,
      title,
      icon: typeof rawPage.icon === "string" ? rawPage.icon : null,
      cover_url: typeof rawPage.cover_url === "string" ? rawPage.cover_url : null,
      content_md: typeof rawPage.content_md === "string" ? rawPage.content_md : "",
      blocks: sanitizedBlocks,
      position:
        typeof rawPage.position === "number" && Number.isFinite(rawPage.position)
          ? Math.trunc(rawPage.position)
          : 0,
      is_published: derivedVis === "public",
      deleted_at: typeof rawPage.deleted_at === "string" ? rawPage.deleted_at : null,
    };

    let { data, error } = await ctx.supabase
      .from("pages")
      .insert({ ...insertRow, visibility: derivedVis })
      .select(PAGE_COLUMNS)
      .single();

    if (
      error &&
      (error.code === "42703" || error.message.toLowerCase().includes("visibility"))
    ) {
      ({ data, error } = await ctx.supabase
        .from("pages")
        .insert(insertRow)
        .select(PAGE_COLUMNS)
        .single());
    }

    if (error || !data) {
      return NextResponse.json(
        { error: `Gagal membuat halaman: ${error?.message ?? "Unknown"}` },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    return attachRefreshedCookie(
      NextResponse.json(
        { page: { ...(data as WorkspacePage), content_loaded: true } },
        { headers: { "Cache-Control": "no-store" } }
      ),
      request,
      ctx.refreshedSealedCookie
    );
  }

  if (action === "upsert") {
    const rawPage =
      payload.page && typeof payload.page === "object" && !Array.isArray(payload.page)
        ? (payload.page as Record<string, unknown>)
        : null;
    if (!rawPage) {
      return NextResponse.json(
        { error: "Data halaman restore tidak lengkap." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const id = typeof rawPage.id === "string" ? rawPage.id.trim() : "";
    const slug = typeof rawPage.slug === "string" ? rawPage.slug.trim() : "";
    const title = typeof rawPage.title === "string" ? rawPage.title : "";
    if (!UUID_REGEX.test(id) || !isValidSlug(slug)) {
      return NextResponse.json(
        { error: "ID atau slug halaman backup tidak valid." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const baseRow = {
      id,
      parent_id:
        typeof rawPage.parent_id === "string" && UUID_REGEX.test(rawPage.parent_id)
          ? rawPage.parent_id
          : null,
      title,
      icon: typeof rawPage.icon === "string" ? rawPage.icon : null,
      cover_url: typeof rawPage.cover_url === "string" ? rawPage.cover_url : null,
      content_md: typeof rawPage.content_md === "string" ? rawPage.content_md : "",
      blocks: sanitizeIncomingBlocks(rawPage.blocks),
      position:
        typeof rawPage.position === "number" && Number.isFinite(rawPage.position)
          ? Math.trunc(rawPage.position)
          : 0,
      is_published: Boolean(rawPage.is_published),
      deleted_at: typeof rawPage.deleted_at === "string" ? rawPage.deleted_at : null,
    };

    let { data, error } = await ctx.supabase
      .from("pages")
      .upsert({ ...baseRow, slug }, { onConflict: "id" })
      .select(PAGE_COLUMNS)
      .single();

    if (
      error &&
      (error.code === "23505" ||
        error.message.toLowerCase().includes("duplicate") ||
        error.message.toLowerCase().includes("slug"))
    ) {
      const fallbackSlug = `${slug.slice(0, 48)}-${id.slice(0, 6).toLowerCase()}`;
      ({ data, error } = await ctx.supabase
        .from("pages")
        .upsert({ ...baseRow, slug: fallbackSlug }, { onConflict: "id" })
        .select(PAGE_COLUMNS)
        .single());
    }

    if (error || !data) {
      return NextResponse.json(
        {
          error: `Gagal memulihkan halaman "${title}": ${error?.message ?? "Unknown"}`,
        },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    return attachRefreshedCookie(
      NextResponse.json(
        { page: { ...(data as WorkspacePage), content_loaded: true } },
        { headers: { "Cache-Control": "no-store" } }
      ),
      request,
      ctx.refreshedSealedCookie
    );
  }

  if (action === "update") {
    const id = typeof payload.id === "string" ? payload.id.trim() : "";
    const rawPatch =
      payload.patch && typeof payload.patch === "object" && !Array.isArray(payload.patch)
        ? (payload.patch as Record<string, unknown>)
        : null;
    if (!UUID_REGEX.test(id) || !rawPatch) {
      return NextResponse.json(
        { error: "ID atau data pembaruan tidak valid." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const safePatch: Record<string, unknown> = {};
    if ("parent_id" in rawPatch) {
      safePatch.parent_id =
        typeof rawPatch.parent_id === "string" && UUID_REGEX.test(rawPatch.parent_id)
          ? rawPatch.parent_id
          : null;
    }
    if (typeof rawPatch.title === "string") {
      safePatch.title = rawPatch.title;
    }
    if ("icon" in rawPatch) {
      safePatch.icon = typeof rawPatch.icon === "string" ? rawPatch.icon : null;
    }
    if ("cover_url" in rawPatch) {
      safePatch.cover_url =
        typeof rawPatch.cover_url === "string" ? rawPatch.cover_url : null;
    }
    if (typeof rawPatch.content_md === "string") {
      safePatch.content_md = rawPatch.content_md;
    }
    if ("blocks" in rawPatch) {
      safePatch.blocks = sanitizeIncomingBlocks(rawPatch.blocks);
    }
    if (typeof rawPatch.position === "number" && Number.isFinite(rawPatch.position)) {
      safePatch.position = Math.trunc(rawPatch.position);
    }
    if (typeof rawPatch.is_published === "boolean") {
      safePatch.is_published = rawPatch.is_published;
    }
    if ("deleted_at" in rawPatch) {
      safePatch.deleted_at =
        typeof rawPatch.deleted_at === "string" ? rawPatch.deleted_at : null;
    }

    if (Object.keys(safePatch).length === 0) {
      return NextResponse.json(
        { error: "Tidak ada kolom valid untuk diperbarui." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const expectedUpdatedAt =
      typeof payload.expected_updated_at === "string"
        ? payload.expected_updated_at.trim()
        : typeof payload.if_updated_at === "string"
          ? payload.if_updated_at.trim()
          : "";

    if (expectedUpdatedAt) {
      const expectedMs = Date.parse(expectedUpdatedAt);
      if (Number.isFinite(expectedMs)) {
        const { data: currentRow, error: checkErr } = await ctx.supabase
          .from("pages")
          .select(PAGE_COLUMNS)
          .eq("id", id)
          .maybeSingle();

        if (checkErr) {
          return NextResponse.json(
            { error: `Gagal memeriksa versi halaman: ${checkErr.message}` },
            { status: 500, headers: { "Cache-Control": "no-store" } }
          );
        }

        if (currentRow) {
          const currentMs = Date.parse((currentRow as WorkspacePage).updated_at);
          if (Number.isFinite(currentMs) && currentMs > expectedMs + 5) {
            return attachRefreshedCookie(
              NextResponse.json(
                {
                  error:
                    "Konflik sinkronisasi: halaman telah diperbarui oleh perangkat lain.",
                  conflict: true,
                  serverPage: {
                    ...(currentRow as WorkspacePage),
                    content_loaded: true,
                  },
                },
                { status: 409, headers: { "Cache-Control": "no-store" } }
              ),
              request,
              ctx.refreshedSealedCookie
            );
          }
        }
      }
    }

    const { data, error } = await ctx.supabase
      .from("pages")
      .update(safePatch)
      .eq("id", id)
      .select(PAGE_COLUMNS)
      .single();

    if (error || !data) {
      return NextResponse.json(
        { error: `Gagal memperbarui halaman: ${error?.message ?? "Unknown"}` },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    return attachRefreshedCookie(
      NextResponse.json(
        { page: { ...(data as WorkspacePage), content_loaded: true } },
        { headers: { "Cache-Control": "no-store" } }
      ),
      request,
      ctx.refreshedSealedCookie
    );
  }

  if (action === "publish_batch") {
    const rawIds = Array.isArray(payload.ids) ? payload.ids : [];
    const validIds = rawIds.filter(
      (item): item is string => typeof item === "string" && UUID_REGEX.test(item)
    );
    if (validIds.length === 0 || typeof payload.isPublished !== "boolean") {
      return NextResponse.json(
        { error: "Daftar ID atau status publikasi tidak valid." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const results: Array<Pick<WorkspacePage, "id" | "is_published" | "updated_at">> =
      [];
    const nextVis: PageVisibilityMode = payload.isPublished ? "public" : "private";
    const { data: existingRows } = await ctx.supabase
      .from("pages")
      .select("id, blocks")
      .in("id", validIds);
    const existingBlocksById = new Map(
      ((existingRows ?? []) as Array<{ id: string; blocks: WorkspacePage["blocks"] }>).map(
        (r) => [r.id, r.blocks]
      )
    );

    for (const id of validIds) {
      const existingBlocks = existingBlocksById.get(id);
      const baseDoc =
        existingBlocks && !Array.isArray(existingBlocks) && existingBlocks.type === "doc"
          ? existingBlocks
          : { type: "doc" as const, content: [], blocks: [] };
      const nextDoc = sanitizeTiptapDocument({
        ...baseDoc,
        meta: {
          ...(baseDoc.meta ?? {}),
          visibility: nextVis,
          has_pin: false,
        },
      });

      let { data, error } = await ctx.supabase
        .from("pages")
        .update({
          is_published: payload.isPublished,
          visibility: nextVis,
          pin_hash: null,
          pin_unlock_secret: null,
          blocks: nextDoc,
        })
        .eq("id", id)
        .select("id, is_published, updated_at")
        .single();

      if (
        error &&
        (error.code === "42703" ||
          error.message.toLowerCase().includes("visibility") ||
          error.message.toLowerCase().includes("pin_hash") ||
          error.message.toLowerCase().includes("pin_unlock_secret"))
      ) {
        ({ data, error } = await ctx.supabase
          .from("pages")
          .update({ is_published: payload.isPublished, blocks: nextDoc })
          .eq("id", id)
          .select("id, is_published, updated_at")
          .single());
      }

      if (error) {
        return NextResponse.json(
          { error: `Gagal memperbarui visibilitas folder: ${error.message}` },
          { status: 400, headers: { "Cache-Control": "no-store" } }
        );
      }
      if (data) {
        results.push(data as Pick<WorkspacePage, "id" | "is_published" | "updated_at">);
      }
    }

    return attachRefreshedCookie(
      NextResponse.json({ rows: results }, { headers: { "Cache-Control": "no-store" } }),
      request,
      ctx.refreshedSealedCookie
    );
  }

  if (action === "set_visibility") {
    const rawIds = Array.isArray(payload.ids) ? payload.ids : [];
    const validIds = rawIds.filter(
      (item): item is string => typeof item === "string" && UUID_REGEX.test(item)
    );
    const visibility = payload.visibility;
    if (
      validIds.length === 0 ||
      (visibility !== "public" && visibility !== "private" && visibility !== "pin")
    ) {
      return NextResponse.json(
        { error: "ID halaman atau mode visibilitas tidak valid." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const mode: PageVisibilityMode = visibility;
    const rawPin = typeof payload.pin === "string" ? payload.pin.trim() : "";
    const keepExistingPin = payload.keepExistingPin === true;

    if (mode === "pin" && rawPin && !isValidNumericPin(rawPin)) {
      return NextResponse.json(
        { error: "PIN harus berupa 4 hingga 12 digit angka." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    // Prefer PostgreSQL pgcrypto RPC so PIN verification works without requiring SUPABASE_SERVICE_ROLE_KEY.
    const rpcRes = await ctx.supabase.rpc("admin_set_page_visibility", {
      target_ids: validIds,
      next_visibility: mode,
      raw_pin: rawPin || null,
      keep_existing_pin: keepExistingPin,
    });

    if (!rpcRes.error && Array.isArray(rpcRes.data)) {
      return attachRefreshedCookie(
        NextResponse.json(
          {
            rows: rpcRes.data as Array<
              Pick<WorkspacePage, "id" | "is_published" | "blocks" | "updated_at">
            >,
          },
          { headers: { "Cache-Control": "no-store" } }
        ),
        request,
        ctx.refreshedSealedCookie
      );
    }

    const rpcMissing =
      rpcRes.error &&
      (rpcRes.error.code === "PGRST202" ||
        rpcRes.error.code === "42883" ||
        rpcRes.error.message.toLowerCase().includes("admin_set_page_visibility"));

    if (rpcRes.error && !rpcMissing) {
      return NextResponse.json(
        { error: `Gagal memperbarui visibilitas: ${rpcRes.error.message}` },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const hasServiceRole = Boolean(getServerSupabaseConfig().serviceRoleKey);
    if (mode === "pin" && !hasServiceRole) {
      return NextResponse.json(
        {
          error:
            "Fungsi PIN database belum terpasang. Jalankan SQL terbaru di supabase/schema.sql pada Supabase SQL Editor.",
        },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const primaryId = validIds[0]!;
    let nextPinHash: string | null = null;

    if (mode === "pin") {
      if (rawPin) {
        nextPinHash = hashNumericPin(rawPin);
      } else if (keepExistingPin) {
        const { data: existingPinRow, error: existingPinErr } = await ctx.supabase
          .from("pages")
          .select("pin_hash")
          .eq("id", primaryId)
          .maybeSingle();
        if (existingPinErr || !existingPinRow?.pin_hash) {
          return NextResponse.json(
            { error: "Masukkan PIN numerik 4-12 digit untuk mengaktifkan kunci PIN." },
            { status: 400, headers: { "Cache-Control": "no-store" } }
          );
        }
        nextPinHash = String(existingPinRow.pin_hash);
      } else {
        return NextResponse.json(
          { error: "Masukkan PIN numerik 4-12 digit untuk mengaktifkan kunci PIN." },
          { status: 400, headers: { "Cache-Control": "no-store" } }
        );
      }
    }

    const { data: existingRows, error: fetchErr } = await ctx.supabase
      .from("pages")
      .select("id, blocks")
      .in("id", validIds);
    if (fetchErr) {
      return NextResponse.json(
        { error: `Gagal membaca metadata halaman: ${fetchErr.message}` },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const isPublished = mode === "public";
    const updatedRows: Array<Pick<WorkspacePage, "id" | "is_published" | "blocks" | "updated_at">> =
      [];

    for (const row of existingRows ?? []) {
      const existingBlocks = (row as { id: string; blocks: WorkspacePage["blocks"] }).blocks;
      const baseDoc =
        existingBlocks && !Array.isArray(existingBlocks) && existingBlocks.type === "doc"
          ? existingBlocks
          : { type: "doc" as const, content: [], blocks: [] };
      const nextDoc = sanitizeTiptapDocument({
        ...baseDoc,
        meta: {
          ...(baseDoc.meta ?? {}),
          visibility: mode,
          has_pin: mode === "pin",
        },
      });

      const primaryUpdate = {
        is_published: isPublished,
        visibility: mode,
        pin_hash: mode === "pin" ? nextPinHash : null,
        blocks: nextDoc,
      };

      let { data: savedRow, error: updateErr } = await ctx.supabase
        .from("pages")
        .update(primaryUpdate)
        .eq("id", row.id)
        .select("id, is_published, blocks, updated_at")
        .single();

      // Allow non-PIN visibility updates on databases not yet migrated with visibility/pin_hash columns.
      if (
        updateErr &&
        mode !== "pin" &&
        (updateErr.code === "42703" ||
          updateErr.message.toLowerCase().includes("visibility") ||
          updateErr.message.toLowerCase().includes("pin_hash"))
      ) {
        ({ data: savedRow, error: updateErr } = await ctx.supabase
          .from("pages")
          .update({ is_published: isPublished, blocks: nextDoc })
          .eq("id", row.id)
          .select("id, is_published, blocks, updated_at")
          .single());
      }

      if (updateErr || !savedRow) {
        return NextResponse.json(
          {
            error:
              mode === "pin" && updateErr?.code === "42703"
                ? "Kolom database visibility/pin_hash belum dimigrasi. Jalankan blok migrasi di supabase/schema.sql."
                : `Gagal memperbarui visibilitas: ${updateErr?.message ?? "Unknown"}`,
          },
          { status: 400, headers: { "Cache-Control": "no-store" } }
        );
      }

      updatedRows.push(
        savedRow as Pick<WorkspacePage, "id" | "is_published" | "blocks" | "updated_at">
      );
    }

    return attachRefreshedCookie(
      NextResponse.json({ rows: updatedRows }, { headers: { "Cache-Control": "no-store" } }),
      request,
      ctx.refreshedSealedCookie
    );
  }

  if (action === "delete") {
    const id = typeof payload.id === "string" ? payload.id.trim() : "";
    if (!UUID_REGEX.test(id)) {
      return NextResponse.json(
        { error: "ID halaman untuk dihapus tidak valid." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const { error } = await ctx.supabase.from("pages").delete().eq("id", id);
    if (error) {
      return NextResponse.json(
        { error: `Gagal menghapus halaman permanen: ${error.message}` },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    return attachRefreshedCookie(
      NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } }),
      request,
      ctx.refreshedSealedCookie
    );
  }

  return NextResponse.json(
    { error: "Aksi halaman tidak dikenali." },
    { status: 400, headers: { "Cache-Control": "no-store" } }
  );
}
