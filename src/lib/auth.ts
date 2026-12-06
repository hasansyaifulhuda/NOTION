import type { AccessRole } from "@/types/workspace";
import { clearGDriveTokenCache } from "@/lib/storage/gdrive";

export interface AuthState {
  role: AccessRole;
  email: string | null;
}

export const GUEST_STATE: AuthState = {
  role: "guest",
  email: null,
};

function normalizeAuthPayload(payload: unknown): AuthState {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return GUEST_STATE;
  }
  const rec = payload as Record<string, unknown>;
  if (rec.role === "admin") {
    return {
      role: "admin",
      email: typeof rec.email === "string" ? rec.email : null,
    };
  }
  return GUEST_STATE;
}

export async function getCurrentAuthState(): Promise<AuthState> {
  if (typeof window === "undefined") return GUEST_STATE;
  try {
    const response = await fetch("/api/auth/session", {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
    });
    if (!response.ok) return GUEST_STATE;
    const data = (await response.json()) as unknown;
    return normalizeAuthPayload(data);
  } catch {
    return GUEST_STATE;
  }
}

export async function signInAdmin(
  email: string,
  password: string
): Promise<AuthState> {
  const trimmedEmail = email.trim();
  if (!trimmedEmail || !password) {
    throw new Error("Email dan kata sandi wajib diisi.");
  }

  let response: Response;
  try {
    response = await fetch("/api/auth/login", {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: trimmedEmail,
        password,
      }),
    });
  } catch {
    throw new Error(
      "Tidak dapat menghubungi server autentikasi. Periksa koneksi internet Anda."
    );
  }

  const data = (await response.json().catch(() => ({}))) as {
    role?: string;
    email?: string | null;
    error?: string;
  };

  if (!response.ok || data.role !== "admin") {
    throw new Error(data.error || "Email atau kata sandi tidak valid.");
  }

  return {
    role: "admin",
    email: typeof data.email === "string" ? data.email : trimmedEmail,
  };
}

export async function signOutAdmin(): Promise<void> {
  clearGDriveTokenCache();
  if (typeof window === "undefined") return;
  try {
    await fetch("/api/auth/logout", {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
    });
  } catch {
    // Ignore network failures during sign-out cleanup.
  }
}
