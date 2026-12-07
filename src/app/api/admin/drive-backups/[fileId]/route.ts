import { NextResponse } from "next/server";
import { downloadDriveBackupRawJson } from "@/lib/server/driveBackup";
import {
  ADMIN_SESSION_COOKIE,
  buildAdminCookieOptions,
  getVerifiedAdminContext,
} from "@/lib/server/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ fileId: string }> }
) {
  const ctx = await getVerifiedAdminContext();
  if (!ctx) {
    return NextResponse.json(
      { error: "Sesi Admin dibutuhkan untuk mengunduh backup." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  const { fileId } = await context.params;
  try {
    const rawJson = await downloadDriveBackupRawJson((fileId ?? "").trim());
    const res = NextResponse.json(
      { rawJson },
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
            : "Gagal mengunduh file backup dari Google Drive.",
      },
      { status: 502, headers: { "Cache-Control": "no-store" } }
    );
  }
}
