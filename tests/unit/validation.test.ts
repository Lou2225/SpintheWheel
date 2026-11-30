import { analyticsEventSchema } from "@/lib/validation/analytics";
import { guestEntrySchema, personNameSchema } from "@/lib/validation/entry";
import { parseEventContent, parseEventSettings } from "@/lib/validation/event-config";
import { describe, expect, it } from "vitest";

describe("Validation Schemas (src/lib/validation/*)", () => {
  describe("personNameSchema", () => {
    it("trims, collapses inner spaces, and preserves Filipino Ñ/ñ and accents", () => {
      expect(personNameSchema.parse("  Maria   Niña  Dela-Cruz  ")).toBe("Maria Niña Dela-Cruz");
      expect(personNameSchema.parse("José Protacio Rizal Jr.")).toBe("José Protacio Rizal Jr.");
    });

    it("converts ALL-CAPS spam into Title Case", () => {
      expect(personNameSchema.parse("JUAN DELA CRUZ")).toBe("Juan Dela Cruz");
    });

    it("rejects digits, emoji, HTML tags, too-short names, and repeated punctuation", () => {
      expect(personNameSchema.safeParse("A").success).toBe(false);
      expect(personNameSchema.safeParse("Juan 123").success).toBe(false);
      expect(personNameSchema.safeParse("<script>alert(1)</script>").success).toBe(false);
      expect(personNameSchema.safeParse("Juan--Cruz").success).toBe(false);
      expect(personNameSchema.safeParse("Juan..Cruz").success).toBe(false);
      expect(personNameSchema.safeParse("Juan 🎄").success).toBe(false);
    });
  });

  describe("guestEntrySchema", () => {
    it("validates and normalizes a complete guest entry", () => {
      const parsed = guestEntrySchema.parse({
        displayName: "  Bea   Alonzo ",
        gcashNumber: "+63 917 555 8899",
        guardianName: "Tita Baby",
        consentGiven: true,
      });

      expect(parsed.displayName).toBe("Bea Alonzo");
      expect(parsed.gcashNumber).toBe("09175558899");
      expect(parsed.guardianName).toBe("Tita Baby");
      expect(parsed.consentGiven).toBe(true);
    });

    it("rejects entry when consentGiven is false", () => {
      const result = guestEntrySchema.safeParse({
        displayName: "Juan Dela Cruz",
        gcashNumber: "09171234567",
        consentGiven: false,
      });
      expect(result.success).toBe(false);
    });
  });

  describe("event-config safe parsers", () => {
    it("provides safe defaults when DB JSONB is null or malformed", () => {
      const content = parseEventContent(null);
      const settings = parseEventSettings({ showAmounts: "invalid" });
      expect(content.title.en).toBeTruthy();
      expect(settings.showAmounts).toBe(true);
      expect(settings.soundsEnabled).toBe(true);
    });
  });

  describe("analyticsEventSchema (Zero-PII rule)", () => {
    it("rejects unexpected PII fields inside props via .strict()", () => {
      const attemptWithPii = analyticsEventSchema.safeParse({
        eventId: "2e3b6890-241c-4636-9f63-111111111111",
        name: "spin_completed",
        props: {
          segmentIndex: 2,
          gcashNumber: "09171234567",
        },
      });
      expect(attemptWithPii.success).toBe(false);
    });
  });
});
