import crypto from "node:crypto";
import {
  isSecureCookieContext,
  sealSignedPayload,
  unsealSignedPayload,
} from "@/lib/server/session";

export const PIN_UNLOCK_COOKIE = "cloudnote_pin_unlocks";
const PIN_REGEX = /^\d{4,12}$/;
const PIN_UNLOCK_TTL_SECONDS = 60 * 60 * 12; // 12 hours
const MAX_UNLOCKED_IDS = 40;

interface PinUnlockPayload {
  ids: string[];
  secrets?: Record<string, string>;
  exp: number;
}

export function isValidNumericPin(raw: string): boolean {
  return PIN_REGEX.test(raw.trim());
}

export function hashNumericPin(rawPin: string): string {
  const pin = rawPin.trim();
  if (!isValidNumericPin(pin)) {
    throw new Error("PIN harus berupa 4 hingga 12 digit angka.");
  }
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(pin, salt, 32).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

export function verifyNumericPin(
  rawPin: string,
  storedHash: string | null | undefined
): boolean {
  if (!storedHash || typeof storedHash !== "string") return false;
  const pin = rawPin.trim();
  if (!isValidNumericPin(pin)) return false;

  const parts = storedHash.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex || !/^[0-9a-f]+$/i.test(expectedHex)) return false;

  try {
    const expectedBuf = Buffer.from(expectedHex, "hex");
    const derivedBuf = crypto.scryptSync(pin, salt, expectedBuf.length);
    if (derivedBuf.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(derivedBuf, expectedBuf);
  } catch {
    return false;
  }
}

export function readUnlockedPinState(rawCookie: string | undefined): {
  ids: Set<string>;
  secrets: Record<string, string>;
} {
  if (!rawCookie) return { ids: new Set(), secrets: {} };
  const parsed = unsealSignedPayload<Partial<PinUnlockPayload>>(rawCookie);
  if (
    !parsed ||
    !Array.isArray(parsed.ids) ||
    typeof parsed.exp !== "number" ||
    Date.now() >= parsed.exp
  ) {
    return { ids: new Set(), secrets: {} };
  }
  const secrets: Record<string, string> = {};
  if (parsed.secrets && typeof parsed.secrets === "object") {
    for (const [k, v] of Object.entries(parsed.secrets)) {
      if (typeof k === "string" && k && typeof v === "string" && v) {
        secrets[k] = v;
      }
    }
  }
  return {
    ids: new Set(
      parsed.ids.filter((id): id is string => typeof id === "string" && id.length > 0)
    ),
    secrets,
  };
}

export function readUnlockedPinIds(rawCookie: string | undefined): Set<string> {
  return readUnlockedPinState(rawCookie).ids;
}

export function sealUnlockedPinEntry(
  existing: { ids: Set<string>; secrets: Record<string, string> },
  newlyUnlockedId: string,
  unlockSecret?: string
): string {
  const nextIds = Array.from(new Set([...existing.ids, newlyUnlockedId])).slice(
    -MAX_UNLOCKED_IDS
  );
  const nextSecrets: Record<string, string> = {};
  for (const id of nextIds) {
    if (existing.secrets[id]) nextSecrets[id] = existing.secrets[id];
  }
  if (unlockSecret) {
    nextSecrets[newlyUnlockedId] = unlockSecret;
  }
  return sealSignedPayload<PinUnlockPayload>({
    ids: nextIds,
    ...(Object.keys(nextSecrets).length > 0 ? { secrets: nextSecrets } : {}),
    exp: Date.now() + PIN_UNLOCK_TTL_SECONDS * 1000,
  });
}

export function sealUnlockedPinIds(existing: Set<string>, newlyUnlockedId: string): string {
  return sealUnlockedPinEntry({ ids: existing, secrets: {} }, newlyUnlockedId);
}

export function buildPinUnlockCookieOptions(request?: Request) {
  return {
    httpOnly: true,
    sameSite: "strict" as const,
    secure: isSecureCookieContext(request),
    path: "/",
    maxAge: PIN_UNLOCK_TTL_SECONDS,
  };
}
