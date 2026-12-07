import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { collectSubtreeIds, getPageVisibility, isFolderPage } from "@/lib/blocks";
import {
  buildPinUnlockCookieOptions,
  isValidNumericPin,
  PIN_UNLOCK_COOKIE,
  readUnlockedPinState,
  sealUnlockedPinEntry,
  verifyNumericPin,
} from "@/lib/server/pin";
import {
  buildClearedCookieOptions,
  checkServerLoginRateLimit,
  clearServerLoginRateLimit,
  createServerServiceClient,
  createServerSupabaseClient,
  getClientRateLimitKey,
  isSameOriginRequest,
  isSessionSecretConfigured,
  recordServerLoginFailure,
} from "@/lib/server/session";
import type { WorkspacePage } from "@/types/workspace";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface PinDbPageRow extends WorkspacePage {
  visibility?: string | null;
  pin_hash?: string | null;
}

interface RpcLookupResponse {
  exists?: boolean;
  target_id?: string;
  root_id?: string;
  root_slug?: string;
  root_title?: string;
  root_icon?: string | null;
  root_is_folder?: boolean;
}

interface RpcVerifyResponse {
  exists?: boolean;
  unlocked?: boolean;
  target_id?: string;
  root_id?: string;
  unlock_secret?: string;
  pages?: WorkspacePage[];
}

function stripPinSensitiveFields(row: PinDbPageRow): WorkspacePage {
  const { pin_hash: _hash, visibility: rawVis, ...rest } = row;
  void _hash;
  const normalizedMeta = !Array.isArray(rest.blocks)
    ? {
        ...(rest.blocks?.meta ?? {}),
        visibility:
          rawVis === "public" || rawVis === "private" || rawVis === "pin"
            ? rawVis
            : getPageVisibility(rest),
        has_pin: rawVis === "pin",
      }
    : undefined;
  return {
    ...rest,
    blocks: Array.isArray(rest.blocks)
      ? rest.blocks
      : {
          type: "doc",
          content: rest.blocks?.content ?? [],
          ...(rest.blocks?.blocks ? { blocks: rest.blocks.blocks } : {}),
          ...(normalizedMeta ? { meta: normalizedMeta } : {}),
        },
    content_loaded: true,
  };
}

function getRowVisibility(row: PinDbPageRow): "public" | "private" | "pin" {
  if (
    row.visibility === "public" ||
    row.visibility === "private" ||
    row.visibility === "pin"
  ) {
    return row.visibility;
  }
  return getPageVisibility(row);
}

async function resolvePinViaServiceRole(slugOrId: { slug?: string; pageId?: string }) {
  const service = createServerServiceClient();
  if (!service) return null;

  const { data, error } = await service
    .from("pages")
    .select(
      "id, parent_id, slug, title, icon, cover_url, content_md, blocks, position, is_published, visibility, pin_hash, deleted_at, created_at, updated_at"
    )
    .is("deleted_at", null)
    .order("position", { ascending: true })
    .order("created_at", { ascending: true });

  if (error || !data) {
    return { kind: "error" as const, status: 500, error: "Gagal memeriksa PIN halaman." };
  }

  const rows = data as PinDbPageRow[];
  const byId = new Map(rows.map((r) => [r.id, r]));
  const target = slugOrId.pageId
    ? byId.get(slugOrId.pageId)
    : slugOrId.slug
      ? rows.find((r) => r.slug === slugOrId.slug)
      : undefined;

  if (!target) return { kind: "not_found" as const };

  const chainFromRoot: PinDbPageRow[] = [];
  const seen = new Set<string>();
  let cursor: PinDbPageRow | undefined = target;
  while (cursor && !seen.has(cursor.id)) {
    seen.add(cursor.id);
    chainFromRoot.unshift(cursor);
    cursor = cursor.parent_id ? byId.get(cursor.parent_id) : undefined;
  }

  for (const node of chainFromRoot) {
    if (getRowVisibility(node) === "private") {
      return { kind: "not_found" as const };
    }
  }

  const pinRoot = chainFromRoot.find((node) => getRowVisibility(node) === "pin");
  if (!pinRoot || !pinRoot.pin_hash) {
    return { kind: "not_found" as const };
  }

  const subtreeIds = collectSubtreeIds(rows, [pinRoot.id]);
  const safeSubtree = rows
    .filter((r) => subtreeIds.has(r.id) && getRowVisibility(r) !== "private")
    .map(stripPinSensitiveFields);

  return {
    kind: "pin" as const,
    targetId: target.id,
    pinRoot,
    safeSubtree,
  };
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const slug = searchParams.get("slug")?.trim() ?? "";
  const pageId = searchParams.get("id")?.trim() ?? "";
  if (!slug && !pageId) {
    return NextResponse.json(
      { exists: false, unlocked: false },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const cookieStore = await cookies();
  const unlockedState = readUnlockedPinState(
    cookieStore.get(PIN_UNLOCK_COOKIE)?.value
  );

  // 1. Try security-definer RPC first (works without requiring SUPABASE_SERVICE_ROLE_KEY).
  try {
    const anonServer = createServerSupabaseClient();
    const { data: metaData, error: metaErr } = await anonServer.rpc(
      "lookup_pin_page_meta",
      {
        target_slug: slug || null,
        target_id: pageId || null,
      }
    );

    if (!metaErr && metaData) {
      const meta = metaData as RpcLookupResponse;
      if (!meta.exists || !meta.root_id) {
        return NextResponse.json(
          { exists: false, unlocked: false },
          { headers: { "Cache-Control": "no-store" } }
        );
      }

      const secret = unlockedState.secrets[meta.root_id];
      if (unlockedState.ids.has(meta.root_id) && secret) {
        const { data: fetchData } = await anonServer.rpc(
          "verify_pin_and_fetch_pages",
          {
            target_slug: slug || null,
            target_id: pageId || null,
            candidate_pin: null,
            candidate_secret: secret,
          }
        );
        const verified = fetchData as RpcVerifyResponse | null;
        if (verified?.unlocked && Array.isArray(verified.pages)) {
          return NextResponse.json(
            {
              exists: true,
              unlocked: true,
              targetPageId: verified.target_id ?? meta.target_id,
              rootId: meta.root_id,
              pages: verified.pages,
            },
            { headers: { "Cache-Control": "no-store" } }
          );
        }
      }

      return NextResponse.json(
        {
          exists: true,
          unlocked: false,
          targetPageId: meta.target_id,
          lockedRoot: {
            id: meta.root_id,
            slug: meta.root_slug ?? slug,
            title: meta.root_title ?? "Materi Dilindungi PIN",
            icon: meta.root_icon ?? null,
            isFolder: Boolean(meta.root_is_folder),
          },
        },
        { headers: { "Cache-Control": "no-store" } }
      );
    }
  } catch {
    // Fall back to service-role inspection if configured.
  }

  // 2. Fallback: direct service-role inspection (for scrypt$ hashes when RPC is absent).
  const lookup = await resolvePinViaServiceRole({
    slug: slug || undefined,
    pageId: pageId || undefined,
  });
  if (!lookup) {
    return NextResponse.json(
      {
        exists: false,
        unlocked: false,
        error: "Fungsi RPC PIN atau SUPABASE_SERVICE_ROLE_KEY belum dikonfigurasi.",
      },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
  if (lookup.kind === "error") {
    return NextResponse.json(
      { exists: false, error: lookup.error },
      { status: lookup.status, headers: { "Cache-Control": "no-store" } }
    );
  }
  if (lookup.kind !== "pin") {
    return NextResponse.json(
      { exists: false, unlocked: false },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  if (unlockedState.ids.has(lookup.pinRoot.id)) {
    return NextResponse.json(
      {
        exists: true,
        unlocked: true,
        targetPageId: lookup.targetId,
        rootId: lookup.pinRoot.id,
        pages: lookup.safeSubtree,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  return NextResponse.json(
    {
      exists: true,
      unlocked: false,
      targetPageId: lookup.targetId,
      lockedRoot: {
        id: lookup.pinRoot.id,
        slug: lookup.pinRoot.slug,
        title: lookup.pinRoot.title,
        icon: lookup.pinRoot.icon,
        isFolder: isFolderPage(lookup.pinRoot),
      },
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json(
      { error: "Permintaan lintas-origin ditolak." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (!isSessionSecretConfigured()) {
    return NextResponse.json(
      { error: "Konfigurasi AUTH_SESSION_SECRET pada server diperlukan untuk PIN." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Payload PIN tidak valid." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const rec =
    body && typeof body === "object" && !Array.isArray(body)
      ? (body as Record<string, unknown>)
      : {};
  const slug = typeof rec.slug === "string" ? rec.slug.trim() : "";
  const pageId = typeof rec.pageId === "string" ? rec.pageId.trim() : "";
  const pin = typeof rec.pin === "string" ? rec.pin.trim() : "";

  if ((!slug && !pageId) || !isValidNumericPin(pin)) {
    return NextResponse.json(
      { error: "PIN harus terdiri dari 4 hingga 12 digit angka." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const cookieStore = await cookies();
  const existingState = readUnlockedPinState(
    cookieStore.get(PIN_UNLOCK_COOKIE)?.value
  );

  // 1. Try security-definer pgcrypto RPC first.
  try {
    const anonServer = createServerSupabaseClient();
    const { data: metaData, error: metaErr } = await anonServer.rpc(
      "lookup_pin_page_meta",
      { target_slug: slug || null, target_id: pageId || null }
    );

    if (metaErr) {
      const rpcMissing =
        metaErr.code === "PGRST202" ||
        metaErr.code === "42883" ||
        metaErr.message.toLowerCase().includes("lookup_pin_page_meta");
      if (!rpcMissing) {
        return NextResponse.json(
          { error: "Terjadi gangguan koneksi database saat memeriksa PIN." },
          { status: 500, headers: { "Cache-Control": "no-store" } }
        );
      }
    }

    if (!metaErr && metaData) {
      const meta = metaData as RpcLookupResponse;
      if (!meta.exists || !meta.root_id) {
        return NextResponse.json(
          { error: "Halaman tidak ditemukan atau tidak dilindungi PIN." },
          { status: 404, headers: { "Cache-Control": "no-store" } }
        );
      }

      const rlKey = getClientRateLimitKey(request, `pin:${meta.root_id}`);
      const blockedSeconds = await checkServerLoginRateLimit(rlKey);
      if (blockedSeconds > 0) {
        return NextResponse.json(
          {
            error: `Terlalu banyak percobaan PIN salah. Coba lagi dalam ${blockedSeconds} detik.`,
          },
          {
            status: 429,
            headers: {
              "Cache-Control": "no-store",
              "Retry-After": String(blockedSeconds),
            },
          }
        );
      }

      const { data: verifyData, error: verifyErr } = await anonServer.rpc(
        "verify_pin_and_fetch_pages",
        {
          target_slug: slug || null,
          target_id: pageId || null,
          candidate_pin: pin,
          candidate_secret: null,
        }
      );

      if (verifyErr) {
        return NextResponse.json(
          { error: "Terjadi gangguan koneksi database saat memverifikasi PIN." },
          { status: 500, headers: { "Cache-Control": "no-store" } }
        );
      }

      if (verifyData) {
        const verified = verifyData as RpcVerifyResponse;
        if (verified.unlocked && verified.root_id && Array.isArray(verified.pages)) {
          await clearServerLoginRateLimit(rlKey);
          const sealed = sealUnlockedPinEntry(
            existingState,
            verified.root_id,
            verified.unlock_secret
          );
          const response = NextResponse.json(
            {
              unlocked: true,
              targetPageId: verified.target_id ?? meta.target_id,
              rootId: verified.root_id,
              pages: verified.pages,
            },
            { headers: { "Cache-Control": "no-store" } }
          );
          response.cookies.set(
            PIN_UNLOCK_COOKIE,
            sealed,
            buildPinUnlockCookieOptions(request)
          );
          return response;
        }

        // Only delegate to service_role if RPC reported failed match because of a legacy scrypt$ hash.
        const serviceCheck = createServerServiceClient();
        if (!serviceCheck) {
          const fail = await recordServerLoginFailure(rlKey);
          return NextResponse.json(
            {
              error:
                fail.cooldownSec >= 60
                  ? `PIN salah berkali-kali. Akses ditahan sementara selama ${fail.cooldownSec} detik.`
                  : "PIN salah. Periksa kembali PIN numerik Anda.",
            },
            {
              status: fail.cooldownSec > 0 ? 429 : 401,
              headers: { "Cache-Control": "no-store" },
            }
          );
        }
      }
    }
  } catch {
    const serviceCheck = createServerServiceClient();
    if (!serviceCheck) {
      return NextResponse.json(
        { error: "Gagal terhubung ke layanan database PIN." },
        { status: 500, headers: { "Cache-Control": "no-store" } }
      );
    }
  }

  // 2. Fallback: service-role verification for legacy scrypt$ hashes.
  const lookup = await resolvePinViaServiceRole({
    slug: slug || undefined,
    pageId: pageId || undefined,
  });
  if (!lookup) {
    return NextResponse.json(
      { error: "Layanan verifikasi PIN server belum dikonfigurasi." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
  if (lookup.kind === "error") {
    return NextResponse.json(
      { error: lookup.error },
      { status: lookup.status, headers: { "Cache-Control": "no-store" } }
    );
  }
  if (lookup.kind !== "pin") {
    return NextResponse.json(
      { error: "Halaman tidak ditemukan atau tidak dilindungi PIN." },
      { status: 404, headers: { "Cache-Control": "no-store" } }
    );
  }

  const rlKey = getClientRateLimitKey(request, `pin:${lookup.pinRoot.id}`);
  const blockedSeconds = await checkServerLoginRateLimit(rlKey);
  if (blockedSeconds > 0) {
    return NextResponse.json(
      {
        error: `Terlalu banyak percobaan PIN salah. Coba lagi dalam ${blockedSeconds} detik.`,
      },
      {
        status: 429,
        headers: {
          "Cache-Control": "no-store",
          "Retry-After": String(blockedSeconds),
        },
      }
    );
  }

  if (!verifyNumericPin(pin, lookup.pinRoot.pin_hash)) {
    const fail = await recordServerLoginFailure(rlKey);
    return NextResponse.json(
      {
        error:
          fail.cooldownSec >= 60
            ? `PIN salah berkali-kali. Akses ditahan sementara selama ${fail.cooldownSec} detik.`
            : "PIN salah. Periksa kembali PIN numerik Anda.",
      },
      {
        status: fail.cooldownSec > 0 ? 429 : 401,
        headers: { "Cache-Control": "no-store" },
      }
    );
  }

  await clearServerLoginRateLimit(rlKey);
  const sealed = sealUnlockedPinEntry(existingState, lookup.pinRoot.id);
  const response = NextResponse.json(
    {
      unlocked: true,
      targetPageId: lookup.targetId,
      rootId: lookup.pinRoot.id,
      pages: lookup.safeSubtree,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
  response.cookies.set(PIN_UNLOCK_COOKIE, sealed, buildPinUnlockCookieOptions(request));
  return response;
}

export async function DELETE(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json(
      { error: "Permintaan lintas-origin ditolak." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }
  const response = NextResponse.json(
    { ok: true },
    { headers: { "Cache-Control": "no-store" } }
  );
  response.cookies.set(PIN_UNLOCK_COOKIE, "", buildClearedCookieOptions(request));
  return response;
}
