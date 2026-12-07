import { NextResponse } from "next/server";
import {
  ADMIN_SESSION_COOKIE,
  buildAdminCookieOptions,
  buildNewSessionPayload,
  checkServerLoginRateLimit,
  clearServerLoginRateLimit,
  createServerSupabaseClient,
  getClientRateLimitKey,
  getServerSupabaseConfig,
  isSameOriginRequest,
  isSessionSecretConfigured,
  recordServerLoginFailure,
  sealAdminSession,
  verifyServerAdminProfile,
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

  const { url, anonKey } = getServerSupabaseConfig();
  if (!url || !anonKey) {
    return NextResponse.json(
      { error: "Supabase belum dikonfigurasi pada environment server." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (!isSessionSecretConfigured()) {
    return NextResponse.json(
      {
        error:
          "Konfigurasi server belum lengkap: AUTH_SESSION_SECRET belum diatur.",
      },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Format payload login tidak valid." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const rec =
    body && typeof body === "object" && !Array.isArray(body)
      ? (body as Record<string, unknown>)
      : {};
  const email = typeof rec.email === "string" ? rec.email.trim() : "";
  const password = typeof rec.password === "string" ? rec.password : "";

  if (!email || !password || email.length > 254 || password.length > 256) {
    return NextResponse.json(
      { error: "Email dan kata sandi wajib diisi dengan format yang benar." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const rlKey = getClientRateLimitKey(request, `login:${email}`);
  const blockedSeconds = await checkServerLoginRateLimit(rlKey);
  if (blockedSeconds > 0) {
    return NextResponse.json(
      {
        error: `Terlalu banyak percobaan login gagal. Coba lagi dalam ${blockedSeconds} detik.`,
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

  const client = createServerSupabaseClient();
  const { data, error } = await client.auth.signInWithPassword({
    email,
    password,
  });

  if (error || !data.user || !data.session?.access_token) {
    const result = await recordServerLoginFailure(rlKey);
    const msg =
      result.cooldownSec >= 60
        ? `Email atau kata sandi tidak valid. Login ditahan sementara selama ${result.cooldownSec} detik.`
        : "Email atau kata sandi tidak valid.";
    return NextResponse.json(
      { error: msg },
      {
        status: result.cooldownSec > 0 ? 429 : 401,
        headers: { "Cache-Control": "no-store" },
      }
    );
  }

  const isAdmin = await verifyServerAdminProfile(
    data.user.id,
    data.session.access_token
  );
  if (!isAdmin) {
    await recordServerLoginFailure(rlKey);
    return NextResponse.json(
      { error: "Akun ini tidak terdaftar sebagai Admin di cloudnote." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  await clearServerLoginRateLimit(rlKey);

  const sessionPayload = buildNewSessionPayload({
    userId: data.user.id,
    email: data.user.email ?? email,
    accessToken: data.session.access_token,
    refreshToken: data.session.refresh_token ?? "",
    expiresInSec: data.session.expires_in,
  });
  const sealed = sealAdminSession(sessionPayload);

  const response = NextResponse.json(
    {
      role: "admin" as const,
      email: sessionPayload.email,
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
  response.cookies.set(
    ADMIN_SESSION_COOKIE,
    sealed,
    buildAdminCookieOptions(request)
  );
  return response;
}
