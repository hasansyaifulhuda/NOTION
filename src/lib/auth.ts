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

  const trimmedEmail = email.trim();
  if (!trimmedEmail || !password) {
    throw new Error("Email dan kata sandi wajib diisi.");
  }

  const { data, error } = await client.auth.signInWithPassword({
    email: trimmedEmail,
    password,
  });

  if (error || !data.user) {
    throw new Error("Email atau kata sandi tidak valid.");
  }

  const isAdmin = await verifyAdminProfile(data.user.id);
  if (!isAdmin) {
    await client.auth.signOut();
    throw new Error("Akun ini tidak terdaftar sebagai Admin di Shanz Workspace.");
  }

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
