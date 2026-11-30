import { z } from "zod";
import { isValidGcash, normalizeGcash } from "../gcash";

/**
 * Allowed characters for participant & guardian names:
 * Unicode letters (including Ñ/ñ and accented characters), spaces, hyphens `-`,
 * apostrophes `'`, and periods `.`, length 2–50.
 */
const NAME_ALLOWED_REGEX = /^[\p{L}][\p{L} .'\-]{1,49}$/u;

/**
 * Rejects repeated punctuation such as `--`, `..`, `''`, or `.-`.
 */
const REPEATED_PUNCTUATION_REGEX = /[.'\-]{2,}/;

/**
 * Normalizes a human name: NFC Unicode normalization, trim outer whitespace,
 * collapse inner whitespace, and convert ALL-CAPS spam (e.g. "LOU VALDELLON")
 * to Title Case while preserving normal mixed case (e.g. "McArthur", "Lou Valdellon").
 */
export function normalizePersonName(rawName: string): string {
  const collapsed = rawName.normalize("NFC").trim().replace(/\s+/g, " ");
  if (
    collapsed.length > 2 &&
    collapsed === collapsed.toUpperCase() &&
    collapsed !== collapsed.toLowerCase()
  ) {
    return collapsed
      .toLowerCase()
      .replace(
        /(^|[\s\-'])(\p{L})/gu,
        (_match, sep: string, char: string) => `${sep}${char.toUpperCase()}`,
      );
  }
  return collapsed;
}

/**
 * Strict Zod schema for a person's display name (shared client ↔ server).
 */
export const personNameSchema = z
  .string()
  .transform(normalizePersonName)
  .refine((val) => val.length >= 2, { message: "nameRequired" })
  .refine((val) => val.length <= 50, { message: "nameTooLong" })
  .refine((val) => !REPEATED_PUNCTUATION_REGEX.test(val), {
    message: "nameRepeatedPunctuation",
  })
  .refine((val) => NAME_ALLOWED_REGEX.test(val), {
    message: "nameInvalidChars",
  });

/**
 * Strict Zod schema for a Philippine GCash mobile number (shared client ↔ server).
 * Normalizes to `09XXXXXXXXX` and validates `^09\d{9}$`.
 */
export const gcashNumberSchema = z
  .string()
  .transform(normalizeGcash)
  .refine(isValidGcash, { message: "gcashInvalid" });

/**
 * Optional guardian name schema (validates with `personNameSchema` when non-empty).
 */
export const optionalGuardianNameSchema = z
  .string()
  .optional()
  .transform((val) => (val ? normalizePersonName(val) : ""))
  .refine(
    (val) => {
      if (!val) {
        return true;
      }
      return (
        val.length >= 2 &&
        val.length <= 50 &&
        !REPEATED_PUNCTUATION_REGEX.test(val) &&
        NAME_ALLOWED_REGEX.test(val)
      );
    },
    { message: "nameInvalidChars" },
  );

/**
 * Full guest entry form schema (Name + GCash + optional Guardian + required Consent).
 */
export const guestEntrySchema = z.object({
  displayName: personNameSchema,
  gcashNumber: gcashNumberSchema,
  guardianName: optionalGuardianNameSchema,
  consentGiven: z.boolean().refine((val) => val === true, {
    message: "consentRequired",
  }),
});

export type GuestEntryInput = z.input<typeof guestEntrySchema>;
export type GuestEntryParsed = z.output<typeof guestEntrySchema>;
