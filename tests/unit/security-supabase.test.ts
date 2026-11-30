import { signLocalAdminToken, verifyLocalAdminToken } from "@/lib/security/admin-session";
import { maskInviteCode } from "@/lib/security/invite-code";
import { checkInMemoryRateLimit, resetInMemoryRateLimits } from "@/lib/security/rate-limit";
import { isSupabaseConfigured, isSupabasePublicConfigured } from "@/lib/supabase/config";
import { beforeEach, describe, expect, it } from "vitest";

describe("Admin session HMAC token signing & verification", () => {
  const secret = "test-secret-key-for-unit-tests-1234";

  it("signs and verifies a valid token within its TTL", () => {
    const now = 1_764_480_000_000;
    const token = signLocalAdminToken(now, 3600, secret);
    expect(verifyLocalAdminToken(token, now + 1000, secret)).toBe(true);
  });

  it("rejects expired, tampered, wrong-secret, or malformed tokens", () => {
    const now = 1_764_480_000_000;
    const token = signLocalAdminToken(now, 60, secret);

    // Expired
    expect(verifyLocalAdminToken(token, now + 61_000, secret)).toBe(false);
    // Wrong secret
    expect(verifyLocalAdminToken(token, now + 1000, "other-secret-key-9999")).toBe(false);
    // Tampered signature
    const tampered = `${token.slice(0, -1)}${token.endsWith("a") ? "b" : "a"}`;
    expect(verifyLocalAdminToken(tampered, now + 1000, secret)).toBe(false);
    // Malformed / empty
    expect(verifyLocalAdminToken(undefined, now, secret)).toBe(false);
    expect(verifyLocalAdminToken("not-a-valid-token", now, secret)).toBe(false);
  });
});

describe("Sliding-window rate limiter & invite masking", () => {
  beforeEach(() => {
    resetInMemoryRateLimits();
  });

  it("allows requests up to maxHits and blocks subsequent calls until window resets", () => {
    const t0 = 1_764_480_000_000;
    expect(checkInMemoryRateLimit("spin:ip1", 3, 60, t0)).toBe(true);
    expect(checkInMemoryRateLimit("spin:ip1", 3, 60, t0 + 1000)).toBe(true);
    expect(checkInMemoryRateLimit("spin:ip1", 3, 60, t0 + 2000)).toBe(true);
    expect(checkInMemoryRateLimit("spin:ip1", 3, 60, t0 + 3000)).toBe(false);

    // Window expires after 60s
    expect(checkInMemoryRateLimit("spin:ip1", 3, 60, t0 + 61_000)).toBe(true);
  });

  it("masks invite codes so full plaintext codes are never persisted as hints", () => {
    expect(maskInviteCode("K7QX-9M2P")).toBe("K7QX-••••");
    expect(maskInviteCode("k7qx9m2p")).toBe("K7QX-••••");
    expect(maskInviteCode("AB12")).toBe("AB••");
  });

  it("reports Supabase as unconfigured when env vars are missing or placeholders", () => {
    expect(isSupabaseConfigured()).toBe(false);
    expect(isSupabasePublicConfigured()).toBe(false);
  });
});
