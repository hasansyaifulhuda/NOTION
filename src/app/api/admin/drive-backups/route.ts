import { NextResponse } from "next/server";
import {
  listServerDriveBackups,
  runFullDatabaseBackupToDrive,
} from "@/lib/server/driveBackup";
import {
  ADMIN_SESSION_COOKIE,
  buildAdminCookieOptions,
  getVerifiedAdminContext,
  isSameOriginRequest,
} from "@/lib/server/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const ctx = await getVerifiedAdminContext();
  if (!ctx) {
    return NextResponse.json(
      { error: "Sesi Admin dibutuhkan untuk mengakses backup Drive." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const backups = await listServerDriveBackups();
    const res = NextResponse.json(
      { backups },
      { headers: { "Cache-Control": "no-store" } }
    );
    if (ctx.refreshedSealedCookie) {
      res.cookies.set(
        ADMIN_SESSION_COOKIE,
        ctx.refreshedSealedCookie,
        buildAdminCookieOptions(request)
      );
    }
    return res;
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Gagal mengambil daftar backup Google Drive.",
      },
      { status: 502, headers: { "Cache-Control": "no-store" } }
    );
  }
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json(
      { error: "Origin permintaan ditolak." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  const ctx = await getVerifiedAdminContext();
  if (!ctx) {
    return NextResponse.json(
      { error: "Sesi Admin dibutuhkan untuk membuat backup Drive." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const result = await runFullDatabaseBackupToDrive({
      force: true,
      supabaseClient: ctx.supabase,
    });
    const res = NextResponse.json(result, {
      headers: { "Cache-Control": "no-store" },
    });
    if (ctx.refreshedSealedCookie) {
      res.cookies.set(
        ADMIN_SESSION_COOKIE,
        ctx.refreshedSealedCookie,
        buildAdminCookieOptions(request)
      );
    }
    return res;
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Gagal menjalankan backup penuh ke Drive.",
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
