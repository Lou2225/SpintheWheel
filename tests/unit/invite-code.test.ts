import {
  formatInviteCode,
  generateInviteCode,
  hashInviteCode,
  isValidInviteCodeFormat,
  normalizeInviteCode,
} from "@/lib/security/invite-code";
import { describe, expect, it } from "vitest";

describe("Invite Code Security (src/lib/security/invite-code.ts)", () => {
  it("generates unambiguous high-entropy codes without 0, O, 1, I, or L", () => {
    for (let i = 0; i < 50; i++) {
      const code = generateInviteCode(10);
      expect(code).toMatch(
        /^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{5}-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{5}$/,
      );
      expect(code).not.toMatch(/[0O1IL]/);
      expect(isValidInviteCodeFormat(code)).toBe(true);
    }
  });

  it("normalizes and formats codes consistently regardless of spaces or lowercase", () => {
    expect(normalizeInviteCode(" k7qx - 9m2p ")).toBe("K7QX9M2P");
    expect(formatInviteCode("k7qx9m2p")).toBe("K7QX-9M2P");
    expect(formatInviteCode("k7qx29m4np")).toBe("K7QX2-9M4NP");
  });

  it("produces deterministic SHA-256 hex hashes for storage", () => {
    const h1 = hashInviteCode("K7QX-9M2P");
    const h2 = hashInviteCode("k7qx9m2p");
    expect(h1).toBe(h2);
    expect(h1).toHaveLength(64);
  });
});
