import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  ADMIN_SESSION_COOKIE,
  buildClearedCookieOptions,
  createServerSupabaseClient,
  isSameOriginRequest,
  unsealAdminSession,
} from "@/lib/server/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json(
      { error: "Permintaan lintas-origin ditolak." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  const cookieStore = await cookies();
  const rawToken = cookieStore.get(ADMIN_SESSION_COOKIE)?.value;
  if (rawToken) {
    const session = unsealAdminSession(rawToken);
    if (session?.sbAccessToken) {
      try {
        const client = createServerSupabaseClient(session.sbAccessToken);
        await client.auth.signOut();
      } catch {
        // Always clear local cookie even if remote signOut fails.
      }
    }
  }

  const response = NextResponse.json(
    { role: "guest" as const, email: null },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
  response.cookies.set(
    ADMIN_SESSION_COOKIE,
    "",
    buildClearedCookieOptions(request)
  );
  return response;
}
