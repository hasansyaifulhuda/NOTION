import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { PIN_UNLOCK_COOKIE, readUnlockedPinState } from "@/lib/server/pin";
import {
  createServerServiceClient,
  createServerSupabaseClient,
  getVerifiedAdminContext,
} from "@/lib/server/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const FILE_ID_REGEX = /^[a-zA-Z0-9_-]{8,128}$/;

interface MediaAccessRpcResult {
  allowed?: boolean;
  scope?: "public" | "pin" | "denied";
}

async function resolveMediaAccess(
  fileId: string,
  isAdmin: boolean
): Promise<{ allowed: boolean; isPublic: boolean }> {
  const cookieStore = await cookies();
  const unlocked = readUnlockedPinState(
    cookieStore.get(PIN_UNLOCK_COOKIE)?.value
  );

  // Check RPC first to determine whether asset belongs to a public page (for CDN cache header) or PIN-unlocked page.
  try {
    const anonServer = createServerSupabaseClient();
    const { data, error } = await anonServer.rpc("check_media_file_access", {
      target_file_id: fileId,
      candidate_secrets: unlocked.secrets,
    });
    if (!error && data) {
      const res = data as MediaAccessRpcResult;
      if (res.allowed && res.scope === "public") {
        return { allowed: true, isPublic: true };
      }
      if (res.allowed && res.scope === "pin") {
        return { allowed: true, isPublic: false };
      }
    }
  } catch {
    // Fall back to admin or service-role inspection below.
  }

  if (isAdmin) {
    return { allowed: true, isPublic: false };
  }

  const service = createServerServiceClient();
  if (service) {
    try {
      const { data } = await service
        .from("pages")
        .select("id, parent_id, is_published, visibility, deleted_at")
        .is("deleted_at", null)
        .or(
          `cover_url.ilike.%${fileId}%,icon.ilike.%${fileId}%,blocks.cs.{"blocks":[{"fileId":"${fileId}"}]}`
        )
        .limit(10);
      const rows = (data ?? []) as Array<{
        id: string;
        parent_id: string | null;
        is_published: boolean;
        visibility?: string | null;
      }>;
      if (rows.some((r) => r.is_published && (r.visibility ?? "public") === "public")) {
        return { allowed: true, isPublic: true };
      }
      if (rows.some((r) => r.visibility === "pin" && unlocked.ids.has(r.id))) {
        return { allowed: true, isPublic: false };
      }
    } catch {
      // Deny on query failure when unauthenticated.
    }
  }

  return { allowed: false, isPublic: false };
}

async function mintServerDriveToken(): Promise<string | null> {
  const tokenUrl = process.env.NEXT_PUBLIC_GDRIVE_TOKEN_URL?.trim();
  if (!tokenUrl) return null;
  try {
    const res = await fetch(tokenUrl, {
      method: "POST",
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { access_token?: string };
    return typeof json.access_token === "string" ? json.access_token : null;
  } catch {
    return null;
  }
}

export async function GET(
  request: Request,
  context: { params: Promise<{ fileId: string }> }
) {
  const { fileId: rawFileId } = await context.params;
  const fileId = (rawFileId ?? "").trim();
  if (!FILE_ID_REGEX.test(fileId)) {
    return NextResponse.json(
      { error: "ID file media tidak valid." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const adminCtx = await getVerifiedAdminContext();
  const access = await resolveMediaAccess(fileId, Boolean(adminCtx));
  if (!access.allowed) {
    return NextResponse.json(
      { error: "Akses media ditolak." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  const cacheControl = access.isPublic
    ? "public, s-maxage=86400, max-age=3600, stale-while-revalidate=86400"
    : "private, max-age=3600";
  const download = new URL(request.url).searchParams.get("download") === "1";

  const driveToken = await mintServerDriveToken();
  if (driveToken) {
    try {
      const upstream = await fetch(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
        {
          headers: { Authorization: `Bearer ${driveToken}` },
          signal: AbortSignal.timeout(25_000),
        }
      );
      if (upstream.ok && upstream.body) {
        const headers = new Headers();
        headers.set(
          "Content-Type",
          upstream.headers.get("content-type") || "application/octet-stream"
        );
        headers.set("Cache-Control", cacheControl);
        headers.set("X-Content-Type-Options", "nosniff");
        if (download) {
          headers.set("Content-Disposition", `attachment; filename="${fileId}"`);
        }
        return new NextResponse(upstream.body, { status: 200, headers });
      }
    } catch {
      // Fall through only for public assets; private assets must not fall back to public Google CDN.
    }
  }

  if (access.isPublic) {
    const publicUrl = download
      ? `https://drive.google.com/uc?export=download&id=${encodeURIComponent(fileId)}`
      : `https://lh3.googleusercontent.com/d/${encodeURIComponent(fileId)}=w1600`;
    const res = NextResponse.redirect(publicUrl, 302);
    res.headers.set("Cache-Control", cacheControl);
    return res;
  }

  return NextResponse.json(
    { error: "Gagal mengambil media terproteksi dari Google Drive." },
    { status: 502, headers: { "Cache-Control": "no-store" } }
  );
}
