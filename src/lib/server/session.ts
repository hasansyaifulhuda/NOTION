import crypto from "node:crypto";
import { cookies } from "next/headers";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export const ADMIN_SESSION_COOKIE = "cloudnote_admin_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days
const REFRESH_LEEWAY_MS = 120_000;
const FALLBACK_RL_MAX_ENTRIES = 200;

export interface AdminCookieSession {
  sub: string;
  email: string;
  role: "admin";
  sbAccessToken: string;
  sbRefreshToken: string;
  sbExpiresAt: number;
  iat: number;
  exp: number;
}

interface LoginRateEntry {
  failures: number;
  lockedUntil: number;
  lastSeen: number;
}

const globalStore = globalThis as typeof globalThis & {
  __cloudnoteDevSessionSecret?: string;
  __cloudnoteFallbackRl?: Map<string, LoginRateEntry>;
};

function getSessionSecretKey(): Buffer | null {
  const configured =
    process.env.AUTH_SESSION_SECRET?.trim() ||
    process.env.SESSION_SECRET?.trim();
  if (configured) {
    return crypto.createHash("sha256").update(configured).digest();
  }

  const serviceRole = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (serviceRole) {
    return crypto
      .createHmac("sha256", serviceRole)
      .update("cloudnote-admin-session-v1")
      .digest();
  }

  if (process.env.NODE_ENV !== "production") {
    if (!globalStore.__cloudnoteDevSessionSecret) {
      globalStore.__cloudnoteDevSessionSecret = crypto.randomBytes(32).toString("hex");
    }
    return crypto
      .createHash("sha256")
      .update(globalStore.__cloudnoteDevSessionSecret)
      .digest();
  }

  return null;
}

export function isSessionSecretConfigured(): boolean {
  return getSessionSecretKey() !== null;
}

export function sealSignedPayload<T>(payload: T, maxLength = 3900): string {
  const key = getSessionSecretKey();
  if (!key) {
    throw new Error("AUTH_SESSION_SECRET belum dikonfigurasi pada server.");
  }

  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const plaintext = Buffer.from(JSON.stringify(payload), "utf8");
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const authTag = cipher.getAuthTag();
  const encoded = Buffer.concat([iv, authTag, ciphertext]).toString("base64url");
  if (encoded.length > maxLength) {
    throw new Error("Ukuran payload sesi melebihi batas cookie.");
  }
  return encoded;
}

export function unsealSignedPayload<T>(token: string, maxLength = 3900): T | null {
  if (!token || token.length > maxLength) return null;
  const key = getSessionSecretKey();
  if (!key) return null;

  try {
    const raw = Buffer.from(token, "base64url");
    if (raw.length < 29) return null;
    const iv = raw.subarray(0, 12);
    const authTag = raw.subarray(12, 28);
    const ciphertext = raw.subarray(28);

    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]).toString("utf8");
    return JSON.parse(decrypted) as T;
  } catch {
    return null;
  }
}

export function sealAdminSession(payload: AdminCookieSession): string {
  return sealSignedPayload(payload);
}

export function unsealAdminSession(token: string): AdminCookieSession | null {
  const parsed = unsealSignedPayload<Partial<AdminCookieSession>>(token);
  if (
    !parsed ||
    parsed.role !== "admin" ||
    typeof parsed.sub !== "string" ||
    !parsed.sub ||
    typeof parsed.email !== "string" ||
    typeof parsed.sbAccessToken !== "string" ||
    !parsed.sbAccessToken ||
    typeof parsed.exp !== "number" ||
    Date.now() >= parsed.exp
  ) {
    return null;
  }
  return parsed as AdminCookieSession;
}

export function isSecureCookieContext(request?: Request): boolean {
  if (process.env.NODE_ENV === "production") return true;
  if (!request) return false;
  const proto = request.headers.get("x-forwarded-proto");
  return proto === "https" || request.url.startsWith("https://");
}

export function buildAdminCookieOptions(request?: Request) {
  return {
    httpOnly: true,
    sameSite: "strict" as const,
    secure: isSecureCookieContext(request),
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  };
}

export function buildClearedCookieOptions(request?: Request) {
  return {
    httpOnly: true,
    sameSite: "strict" as const,
    secure: isSecureCookieContext(request),
    path: "/",
    maxAge: 0,
  };
}

/**
 * Verifies same-origin for browser-initiated state-changing API requests alongside SameSite=Strict.
 */
export function isSameOriginRequest(request: Request): boolean {
  const host =
    request.headers.get("x-forwarded-host") || request.headers.get("host");
  if (!host) return false;

  const origin = request.headers.get("origin");
  if (origin) {
    try {
      return new URL(origin).host.toLowerCase() === host.toLowerCase();
    } catch {
      return false;
    }
  }

  const referer = request.headers.get("referer");
  if (referer) {
    try {
      return new URL(referer).host.toLowerCase() === host.toLowerCase();
    } catch {
      return false;
    }
  }

  const fetchSite = request.headers.get("sec-fetch-site");
  return fetchSite === "same-origin" || fetchSite === "none";
}

export function getClientRateLimitKey(request: Request, scope: string): string {
  const realIp =
    request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip")?.trim() ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown";
  const safeIp = realIp.replace(/[^a-zA-Z0-9.:_-]/g, "").slice(0, 64) || "unknown";
  const safeScope = scope.trim().toLowerCase().slice(0, 128);
  return `${safeIp}::${safeScope}`;
}

function getRateLimitClient(): SupabaseClient | null {
  const { url, anonKey } = getServerSupabaseConfig();
  if (!url || !anonKey) return null;
  return createServerServiceClient() ?? createServerSupabaseClient();
}

function getFallbackRateMap(): Map<string, LoginRateEntry> {
  if (!globalStore.__cloudnoteFallbackRl) {
    globalStore.__cloudnoteFallbackRl = new Map<string, LoginRateEntry>();
  }
  return globalStore.__cloudnoteFallbackRl;
}

export async function checkServerLoginRateLimit(key: string): Promise<number> {
  const client = getRateLimitClient();
  if (client) {
    try {
      const { data, error } = await client.rpc("check_rate_limit", {
        target_key: key,
      });
      if (!error && typeof data === "number") {
        return Math.max(0, data);
      }
    } catch {
      // Fall back below if persistent RPC is unavailable.
    }
  }
  const entry = getFallbackRateMap().get(key);
  if (!entry) return 0;
  const remaining = entry.lockedUntil - Date.now();
  return remaining > 0 ? Math.ceil(remaining / 1000) : 0;
}

export async function recordServerLoginFailure(key: string): Promise<{
  failures: number;
  cooldownSec: number;
}> {
  const client = getRateLimitClient();
  if (client) {
    try {
      const { data, error } = await client.rpc("record_rate_limit_failure", {
        target_key: key,
      });
      if (!error && Array.isArray(data) && data[0]) {
        const row = data[0] as { failures?: number; cooldown_sec?: number };
        return {
          failures: Number(row.failures ?? 1),
          cooldownSec: Number(row.cooldown_sec ?? 0),
        };
      }
    } catch {
      // Fall back below if persistent RPC is unavailable.
    }
  }

  const map = getFallbackRateMap();
  const now = Date.now();
  if (map.size >= FALLBACK_RL_MAX_ENTRIES) {
    for (const [k, v] of map.entries()) {
      if (now - v.lastSeen > 10 * 60_000) map.delete(k);
    }
  }
  const prev = map.get(key);
  const failures = (prev && now - prev.lastSeen < 15 * 60_000 ? prev.failures : 0) + 1;
  const cooldownSec =
    failures >= 5
      ? 60 * Math.min(15, 2 ** (failures - 5))
      : failures === 4
        ? 15
        : failures === 3
          ? 5
          : 0;
  map.set(key, {
    failures,
    lockedUntil: cooldownSec > 0 ? now + cooldownSec * 1000 : 0,
    lastSeen: now,
  });
  return { failures, cooldownSec };
}

export async function clearServerLoginRateLimit(key: string): Promise<void> {
  getFallbackRateMap().delete(key);
  const client = getRateLimitClient();
  if (client) {
    try {
      await client.rpc("clear_rate_limit", { target_key: key });
    } catch {
      // Ignore cleanup failures.
    }
  }
}

export function getServerSupabaseConfig(): {
  url: string;
  anonKey: string;
  serviceRoleKey: string;
} {
  return {
    url: process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "",
    anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "",
    serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "",
  };
}

export function createServerSupabaseClient(accessToken?: string): SupabaseClient {
  const { url, anonKey } = getServerSupabaseConfig();
  if (!url || !anonKey) {
    throw new Error("Konfigurasi Supabase belum diisi pada environment server.");
  }

  return createClient(url, anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    ...(accessToken
      ? {
          global: {
            headers: {
              Authorization: `Bearer ${accessToken}`,
            },
          },
        }
      : {}),
  });
}

export function createServerServiceClient(): SupabaseClient | null {
  const { url, serviceRoleKey } = getServerSupabaseConfig();
  if (!url || !serviceRoleKey) return null;

  return createClient(url, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

export async function verifyServerAdminProfile(
  userId: string,
  accessToken: string
): Promise<boolean> {
  const client = createServerSupabaseClient(accessToken);
  const { data, error } = await client
    .from("admin_profiles")
    .select("user_id")
    .eq("user_id", userId)
    .maybeSingle();
  return !error && Boolean(data?.user_id);
}

export interface VerifiedAdminContext {
  session: AdminCookieSession;
  supabase: SupabaseClient;
  refreshedSealedCookie: string | null;
}

/**
 * Reads and verifies the HTTP-only signed Admin session cookie, refreshes the underlying
 * Supabase access token if nearing expiry, and returns an RLS-authenticated client.
 */
export async function getVerifiedAdminContext(): Promise<VerifiedAdminContext | null> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(ADMIN_SESSION_COOKIE)?.value;
  if (!rawToken) return null;

  const parsed = unsealAdminSession(rawToken);
  if (!parsed) return null;

  const { url, anonKey } = getServerSupabaseConfig();
  if (!url || !anonKey) return null;

  let activeSession = parsed;
  let refreshedSealedCookie: string | null = null;

  if (
    parsed.sbRefreshToken &&
    Date.now() + REFRESH_LEEWAY_MS >= parsed.sbExpiresAt
  ) {
    const anonClient = createServerSupabaseClient();
    const { data, error } = await anonClient.auth.refreshSession({
      refresh_token: parsed.sbRefreshToken,
    });
    if (error || !data.session?.access_token || !data.user) {
      return null;
    }

    const isAdmin = await verifyServerAdminProfile(
      data.user.id,
      data.session.access_token
    );
    if (!isAdmin) return null;

    const expiresInSec = data.session.expires_in ?? 3600;
    activeSession = {
      sub: data.user.id,
      email: data.user.email ?? parsed.email,
      role: "admin",
      sbAccessToken: data.session.access_token,
      sbRefreshToken: data.session.refresh_token || parsed.sbRefreshToken,
      sbExpiresAt: Date.now() + expiresInSec * 1000,
      iat: parsed.iat,
      exp: Date.now() + SESSION_TTL_SECONDS * 1000,
    };
    refreshedSealedCookie = sealAdminSession(activeSession);
  } else {
    const isAdmin = await verifyServerAdminProfile(
      activeSession.sub,
      activeSession.sbAccessToken
    );
    if (!isAdmin) return null;
  }

  return {
    session: activeSession,
    supabase: createServerSupabaseClient(activeSession.sbAccessToken),
    refreshedSealedCookie,
  };
}

export function buildNewSessionPayload(params: {
  userId: string;
  email: string;
  accessToken: string;
  refreshToken: string;
  expiresInSec?: number;
}): AdminCookieSession {
  const now = Date.now();
  return {
    sub: params.userId,
    email: params.email,
    role: "admin",
    sbAccessToken: params.accessToken,
    sbRefreshToken: params.refreshToken,
    sbExpiresAt: now + (params.expiresInSec ?? 3600) * 1000,
    iat: now,
    exp: now + SESSION_TTL_SECONDS * 1000,
  };
}
