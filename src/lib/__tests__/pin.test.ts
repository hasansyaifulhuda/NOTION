import { describe, expect, it } from "vitest";
import {
  hashNumericPin,
  isValidNumericPin,
  verifyNumericPin,
} from "@/lib/server/pin";

describe("server numeric PIN hashing & verification", () => {
  it("validates 4-12 digit numeric PIN rules", () => {
    expect(isValidNumericPin("1234")).toBe(true);
    expect(isValidNumericPin("00421988")).toBe(true);
    expect(isValidNumericPin("123")).toBe(false);
    expect(isValidNumericPin("12ab")).toBe(false);
    expect(isValidNumericPin("1234567890123")).toBe(false);
  });

  it("hashes PIN with random scrypt salt and verifies correctly in constant time", () => {
    const hashA = hashNumericPin("2501");
    const hashB = hashNumericPin("2501");
    expect(hashA).not.toBe(hashB);
    expect(hashA.startsWith("scrypt$")).toBe(true);

    expect(verifyNumericPin("2501", hashA)).toBe(true);
    expect(verifyNumericPin("2502", hashA)).toBe(false);
    expect(verifyNumericPin("abcd", hashA)).toBe(false);
    expect(verifyNumericPin("2501", null)).toBe(false);
    expect(verifyNumericPin("2501", "invalid-format")).toBe(false);
  });
});
