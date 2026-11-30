/**
 * GCash number normalization, formatting, validation, and RA 10173 privacy masking utilities.
 * Source of truth: `GEMINI.md` §5 and `docs/PLAN.md` §8.
 */

const NORMALIZED_GCASH_REGEX = /^09\d{9}$/;

/**
 * Normalizes any accepted Philippine mobile input (`09171234567`, `0917 123 4567`,
 * `0917-123-4567`, `+639171234567`, `639171234567`) into the canonical 11-digit
 * `09XXXXXXXXX` format.
 */
export function normalizeGcash(rawInput: string): string {
  const digitsOnly = rawInput.replace(/\D/g, "");

  if (digitsOnly.length === 12 && digitsOnly.startsWith("639")) {
    return `0${digitsOnly.slice(2)}`;
  }

  if (digitsOnly.length === 10 && digitsOnly.startsWith("9")) {
    return `0${digitsOnly}`;
  }

  return digitsOnly;
}

/**
 * Checks whether the input normalizes to a valid 11-digit PH mobile number (`^09\d{9}$`).
 * Does not hardcode carrier prefixes because mobile number portability allows any `09XX`.
 */
export function isValidGcash(rawInput: string): boolean {
  const normalized = normalizeGcash(rawInput);
  return NORMALIZED_GCASH_REGEX.test(normalized);
}

/**
 * Formats a raw or partial GCash string for live input display (`0917 123 4567`).
 * Strips non-digits and caps at 11 normalized digits.
 */
export function formatGcash(rawInput: string): string {
  const normalized = normalizeGcash(rawInput).slice(0, 11);

  if (normalized.length <= 4) {
    return normalized;
  }
  if (normalized.length <= 7) {
    return `${normalized.slice(0, 4)} ${normalized.slice(4)}`;
  }
  return `${normalized.slice(0, 4)} ${normalized.slice(4, 7)} ${normalized.slice(7, 11)}`;
}

/**
 * Masks a GCash number for public display on the Wall of Blessings (`0917 ••• ••67`).
 * Never throws; returns a generic mask if the input is malformed.
 */
export function maskGcash(rawInput: string): string {
  const normalized = normalizeGcash(rawInput);
  if (!NORMALIZED_GCASH_REGEX.test(normalized)) {
    return "09•• ••• ••••";
  }
  const prefix = normalized.slice(0, 4);
  const suffix = normalized.slice(-2);
  return `${prefix} ••• ••${suffix}`;
}
