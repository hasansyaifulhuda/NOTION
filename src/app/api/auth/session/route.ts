import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  ADMIN_SESSION_COOKIE,
  buildAdminCookieOptions,
  buildClearedCookieOptions,
  getVerifiedAdminContext,
} from "@/lib/server/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const cookieStore = await cookies();
  const hadCookie = Boolean(cookieStore.get(ADMIN_SESSION_COOKIE)?.value);

  const ctx = await getVerifiedAdminContext();
  if (!ctx) {
    const response = NextResponse.json(
      { role: "guest" as const, email: null },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
    if (hadCookie) {
      response.cookies.set(
        ADMIN_SESSION_COOKIE,
        "",
        buildClearedCookieOptions(request)
      );
    }
    return response;
  }

  const response = NextResponse.json(
    {
      role: "admin" as const,
      email: ctx.session.email,
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );

  if (ctx.refreshedSealedCookie) {
    response.cookies.set(
      ADMIN_SESSION_COOKIE,
      ctx.refreshedSealedCookie,
      buildAdminCookieOptions(request)
    );
  }

  return response;
}
