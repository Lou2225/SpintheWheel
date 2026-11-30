import { z } from "zod";

const NO_HTML_REGEX = /^[^<>]*$/;
const HEX_COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const PAYOUT_REF_REGEX = /^[A-Za-z0-9\s\-_#./]*$/;

/**
 * Sanitizes integer numeric input to digits only (capped at `maxDigits`).
 */
export function sanitizeIntegerInput(raw: string, maxDigits = 8): string {
  return raw.replace(/\D/g, "").slice(0, maxDigits);
}

/**
 * Sanitizes a percentage string to digits with at most one decimal point.
 */
export function sanitizePercentInput(raw: string): string {
  const cleaned = raw.replace(/[^0-9.]/g, "");
  const [whole, ...rest] = cleaned.split(".");
  if (rest.length === 0) {
    return (whole ?? "").slice(0, 3);
  }
  return `${(whole ?? "").slice(0, 3)}.${rest.join("").slice(0, 2)}`;
}

/**
 * Sanitizes a custom invite code input to uppercase alphanumeric + hyphen only (max 13 chars).
 */
export function sanitizeInviteCodeInput(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, "")
    .slice(0, 13);
}

export const adminEventFormSchema = z.object({
  status: z.enum(["draft", "live", "paused", "ended"]),
  budgetCapPhp: z
    .number({ invalid_type_error: "Budget cap must be a valid whole peso amount." })
    .int("Budget cap must be a whole peso amount.")
    .min(0, "Budget cap cannot be negative.")
    .max(10_000_000, "Budget cap cannot exceed ₱ 10,000,000."),
  titleEn: z
    .string()
    .trim()
    .min(2, "Event headline must be at least 2 characters.")
    .max(80, "Event headline must be 80 characters or fewer.")
    .regex(NO_HTML_REGEX, "HTML tags (< or >) are not allowed."),
  titleFil: z
    .string()
    .trim()
    .max(80, "Filipino headline must be 80 characters or fewer.")
    .regex(NO_HTML_REGEX, "HTML tags (< or >) are not allowed.")
    .optional()
    .default(""),
  wallTitleEn: z
    .string()
    .trim()
    .max(60, "Winners Board title must be 60 characters or fewer.")
    .regex(NO_HTML_REGEX, "HTML tags (< or >) are not allowed.")
    .optional()
    .default(""),
  subtitleEn: z
    .string()
    .trim()
    .max(180, "Registration subtitle must be 180 characters or fewer.")
    .regex(NO_HTML_REGEX, "HTML tags (< or >) are not allowed.")
    .optional()
    .default(""),
  endsDate: z
    .string()
    .trim()
    .refine((v) => v === "" || ISO_DATE_REGEX.test(v), "Please select a valid calendar date.")
    .optional()
    .default(""),
});

export type AdminEventFormInput = z.input<typeof adminEventFormSchema>;

export const adminPrizeWedgeSchema = z
  .object({
    id: z.string().min(1),
    rewardType: z.enum(["cash", "item", "try_again", "no_prize"]).default("cash"),
    tierName: z
      .string()
      .trim()
      .min(1, "Enter a tier name.")
      .max(40, "Tier name must be 40 characters or fewer.")
      .regex(NO_HTML_REGEX, "HTML tags (< or >) are not allowed."),
    label: z
      .string()
      .trim()
      .min(1, "Enter a prize label.")
      .max(60, "Prize label must be 60 characters or fewer.")
      .regex(NO_HTML_REGEX, "HTML tags (< or >) are not allowed."),
    amountPhp: z
      .number()
      .int("Amount must be a whole peso figure.")
      .min(0, "Amount cannot be negative.")
      .max(1_000_000, "Amount cannot exceed ₱ 1,000,000."),
    weight: z
      .number()
      .min(0, "Win chance cannot be negative.")
      .max(100, "Win chance cannot exceed 100%."),
    stockRemaining: z
      .number()
      .int("Stock limit must be a whole number.")
      .min(0, "Stock cannot be negative.")
      .max(100_000, "Stock cannot exceed 100,000.")
      .nullable(),
    wheelSlots: z
      .number()
      .int("Wheel quantity must be a whole number.")
      .min(1, "At least 1 wedge copy is required.")
      .max(6, "Maximum 6 wheel copies per prize.")
      .default(1),
    color: z.string().regex(HEX_COLOR_REGEX, "Choose a valid 6-digit hex color."),
    isActive: z.boolean(),
  })
  .superRefine((val, ctx) => {
    if (val.isActive && val.rewardType === "cash" && val.amountPhp < 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["amountPhp"],
        message: "Active cash prizes must be at least ₱ 1.",
      });
    }
  });

export const adminCreateInviteSchema = z.object({
  nicknameHint: z
    .string()
    .trim()
    .max(50, "Recipient name must be 50 characters or fewer.")
    .regex(NO_HTML_REGEX, "HTML tags (< or >) are not allowed.")
    .optional()
    .default(""),
  customCode: z
    .string()
    .trim()
    .optional()
    .refine((val) => {
      if (!val) return true;
      const clean = val.toUpperCase().replace(/[\s\-]/g, "");
      return clean.length >= 6 && clean.length <= 12 && /^[A-Z0-9]+$/.test(clean);
    }, "Invite code must be 6–12 letters or numbers."),
  expiresDate: z
    .string()
    .trim()
    .refine((v) => v === "" || ISO_DATE_REGEX.test(v), "Please select a valid expiration date.")
    .optional()
    .default(""),
});

export const adminInviteMessageSchema = z
  .string()
  .trim()
  .min(5, "Invitation message cannot be empty.")
  .max(600, "Keep the invitation message within 600 characters.");

export const adminPayoutRefSchema = z
  .string()
  .trim()
  .max(48, "Reference number must be 48 characters or fewer.")
  .regex(PAYOUT_REF_REGEX, "Use letters, numbers, spaces, or - _ # . / only.");
