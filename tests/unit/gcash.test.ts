import { formatGcash, isValidGcash, maskGcash, normalizeGcash } from "@/lib/gcash";
import { describe, expect, it } from "vitest";

describe("GCash Utilities (src/lib/gcash.ts)", () => {
  describe("normalizeGcash", () => {
    it("keeps standard 11-digit 09XXXXXXXXX numbers unchanged", () => {
      expect(normalizeGcash("09171234567")).toBe("09171234567");
    });

    it("strips spaces, dashes, and parentheses", () => {
      expect(normalizeGcash("0917 123 4567")).toBe("09171234567");
      expect(normalizeGcash("0917-123-4567")).toBe("09171234567");
    });

    it("converts +639XXXXXXXXX and 639XXXXXXXXX to 09XXXXXXXXX", () => {
      expect(normalizeGcash("+639171234567")).toBe("09171234567");
      expect(normalizeGcash("639171234567")).toBe("09171234567");
      expect(normalizeGcash("+63 917 123 4567")).toBe("09171234567");
    });

    it("converts 10-digit 9XXXXXXXXX to 09XXXXXXXXX", () => {
      expect(normalizeGcash("9171234567")).toBe("09171234567");
    });
  });

  describe("isValidGcash", () => {
    it("accepts valid Philippine mobile numbers across all supported formats", () => {
      expect(isValidGcash("09171234567")).toBe(true);
      expect(isValidGcash("0998 765 4321")).toBe(true);
      expect(isValidGcash("+639151112233")).toBe(true);
      expect(isValidGcash("639081234567")).toBe(true);
    });

    it("rejects numbers that do not start with 09 after normalization or have wrong length", () => {
      expect(isValidGcash("08171234567")).toBe(false);
      expect(isValidGcash("0917123456")).toBe(false);
      expect(isValidGcash("091712345678")).toBe(false);
      expect(isValidGcash("abc")).toBe(false);
      expect(isValidGcash("")).toBe(false);
    });
  });

  describe("formatGcash", () => {
    it("formats partial and full inputs as 0917 123 4567", () => {
      expect(formatGcash("0917")).toBe("0917");
      expect(formatGcash("091712")).toBe("0917 12");
      expect(formatGcash("09171234567")).toBe("0917 123 4567");
      expect(formatGcash("+639171234567")).toBe("0917 123 4567");
    });
  });

  describe("maskGcash (RA 10173 Data Privacy compliance)", () => {
    it("masks the middle 5 digits and never leaks the full GCash number", () => {
      const full = "09171234567";
      const masked = maskGcash(full);
      expect(masked).toBe("0917 ••• ••67");
      expect(masked).not.toContain("12345");
    });

    it("returns a safe placeholder mask if given invalid input", () => {
      expect(maskGcash("invalid")).toBe("09•• ••• ••••");
    });
  });
});
