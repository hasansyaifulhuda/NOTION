import { NextResponse } from "next/server";
import {
  runFullDatabaseBackupToDrive,
  verifyCronBearerToken,
} from "@/lib/server/driveBackup";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function handleCronKeepaliveBackup(request: Request) {
  if (!verifyCronBearerToken(request)) {
    return NextResponse.json(
      { error: "Unauthorized cron token." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  const force = new URL(request.url).searchParams.get("force") === "true";

  try {
    const result = await runFullDatabaseBackupToDrive({ force });
    return NextResponse.json(result, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Gagal menjalankan keepalive & auto-backup Drive.",
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}

export async function GET(request: Request) {
  return handleCronKeepaliveBackup(request);
}

export async function POST(request: Request) {
  return handleCronKeepaliveBackup(request);
}
