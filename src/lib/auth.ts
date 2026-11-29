import type { AccessRole } from "@/types/workspace";
import { clearGDriveTokenCache } from "@/lib/storage/gdrive";
import { getSupabaseClient } from "@/lib/storage/supabase";

export interface AuthState {
  role: AccessRole;
  email: string | null;
}

export const GUEST_STATE: AuthState = {
  role: "guest",
  email: null,
};

const LOGIN_RL_KEY = "cloudnote_login_rl";

interface LoginRateState {
  failures: number;
  lockedUntil: number;
}

let memoryRateState: LoginRateState = { failures: 0, lockedUntil: 0 };

function readLoginRateState(): LoginRateState {
  if (typeof window === "undefined") return memoryRateState;
  try {
    const raw = window.sessionStorage.getItem(LOGIN_RL_KEY);
    if (!raw) return memoryRateState;
    const parsed = JSON.parse(raw) as Partial<LoginRateState>;
    if (
      typeof parsed.failures === "number" &&
      typeof parsed.lockedUntil === "number"
    ) {
      memoryRateState = {
        failures: Math.max(0, parsed.failures),
        lockedUntil: Math.max(0, parsed.lockedUntil),
      };
    }
  } catch {
    // Ignore storage errors in restricted browsing contexts.
  }
  return memoryRateState;
}

function writeLoginRateState(next: LoginRateState) {
  memoryRateState = next;
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(LOGIN_RL_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors.
  }
}

function recordLoginFailure(): number {
  const current = readLoginRateState();
  const failures = current.failures + 1;
  // Progressive cooldown: 1-2 fails -> brief delay; 3rd -> 5s; 4th -> 15s; 5+ -> 60s.
  const cooldownMs =
    failures >= 5 ? 60_000 : failures === 4 ? 15_000 : failures === 3 ? 5_000 : 0;
  writeLoginRateState({
    failures,
    lockedUntil: cooldownMs > 0 ? Date.now() + cooldownMs : 0,
  });
  return failures;
}

function resetLoginRateState() {
  writeLoginRateState({ failures: 0, lockedUntil: 0 });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function verifyAdminProfile(userId: string): Promise<boolean> {
  const client = getSupabaseClient();
  if (!client) return false;

  const { data, error } = await client
    .from("admin_profiles")
    .select("user_id")
    .eq("user_id", userId)
    .maybeSingle();

  return !error && Boolean(data?.user_id);
}

export async function getCurrentAuthState(): Promise<AuthState> {
  const client = getSupabaseClient();
  if (!client) return GUEST_STATE;

  const { data, error } = await client.auth.getSession();
  if (error || !data.session?.user) return GUEST_STATE;

  const isAdmin = await verifyAdminProfile(data.session.user.id);
  if (!isAdmin) return GUEST_STATE;

  return {
    role: "admin",
    email: data.session.user.email ?? null,
  };
}

export async function signInAdmin(email: string, password: string): Promise<AuthState> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error("Supabase belum dikonfigurasi. Lengkapi variabel environment terlebih dahulu.");
  }

  const rl = readLoginRateState();
  const remainingMs = rl.lockedUntil - Date.now();
  if (remainingMs > 0) {
    const secs = Math.ceil(remainingMs / 1000);
    throw new Error(`Terlalu banyak percobaan login gagal. Coba lagi dalam ${secs} detik.`);
  }

  const trimmedEmail = email.trim();
  if (!trimmedEmail || !password) {
    throw new Error("Email dan kata sandi wajib diisi.");
  }

  // Progressive throttle after prior failures to slow brute-force attempts.
  if (rl.failures > 0) {
    await sleep(Math.min(2000, rl.failures * 500));
  }

  const { data, error } = await client.auth.signInWithPassword({
    email: trimmedEmail,
    password,
  });

  if (error || !data.user) {
    const count = recordLoginFailure();
    if (count >= 5) {
      throw new Error("Email atau kata sandi tidak valid. Login ditahan sementara selama 60 detik.");
    }
    throw new Error("Email atau kata sandi tidak valid.");
  }

  const isAdmin = await verifyAdminProfile(data.user.id);
  if (!isAdmin) {
    await client.auth.signOut();
    recordLoginFailure();
    throw new Error("Akun ini tidak terdaftar sebagai Admin di cloudnote.");
  }

  resetLoginRateState();
  return {
    role: "admin",
    email: data.user.email ?? trimmedEmail,
  };
}

export async function signOutAdmin(): Promise<void> {
  clearGDriveTokenCache();
  const client = getSupabaseClient();
  if (!client) return;
  await client.auth.signOut();
}
