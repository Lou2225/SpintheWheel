import { z } from "zod";

/**
 * Localized text record stored in JSONB (`{ en: string, fil?: string }`).
 */
export const localizedTextSchema = z.object({
  en: z.string().trim().min(1).max(240),
  fil: z.string().trim().max(240).optional(),
});

/**
 * Admin-configurable event content stored in `events.content` JSONB.
 */
export const eventContentSchema = z.object({
  title: localizedTextSchema.default({
    en: "Spin the Wheel",
    fil: "Spin the Wheel",
  }),
  greeting: localizedTextSchema.default({
    en: "Complete your registration below to unlock your verified one-time spin.",
    fil: "Kumpletuhin ang iyong detalye sa ibaba para sa iyong verified one-time spin.",
  }),
  wallTitle: localizedTextSchema.default({
    en: "Winners Board",
    fil: "Winners Board",
  }),
  resultHeadline: localizedTextSchema.default({
    en: "Congratulations on Your Reward!",
    fil: "Binabati Ka Namin sa Iyong Premyo!",
  }),
});

/**
 * Admin-configurable event toggles stored in `events.settings` JSONB.
 */
export const eventSettingsSchema = z.object({
  showAmounts: z.boolean().default(true),
  soundsEnabled: z.boolean().default(true),
  defaultVolume: z.number().min(0).max(1).default(0.75),
  showGuardianField: z.boolean().default(true),
  introEnabled: z.boolean().default(true),
  wheelSlotsByPrizeId: z.record(z.string(), z.number().int().min(1).max(6)).optional(),
});

/**
 * Allowed built-in 3D stage scenery preset IDs (`events.theme_preset`).
 */
export const builtInSceneryIdSchema = z.enum([
  "studio-default",
  "christmas",
  "new-year",
  "birthday",
  "halloween",
  "wishing-pond",
]);

/**
 * Normalizes any persisted `events.theme_preset` string (including legacy `"gabi-ng-parol"`)
 * into a validated built-in scenery ID.
 */
export function normalizeThemePresetId(raw: unknown): z.infer<typeof builtInSceneryIdSchema> {
  if (raw === "gabi-ng-parol") {
    return "christmas";
  }
  const parsed = builtInSceneryIdSchema.safeParse(raw);
  return parsed.success ? parsed.data : "studio-default";
}

/**
 * Optional token overrides stored in `events.theme_overrides` JSONB.
 */
export const hexColorSchema = z.string().regex(/^#[0-9A-Fa-f]{6}$/);

export const themeOverridesSchema = z
  .object({
    surfaceBase: hexColorSchema.optional(),
    surfaceElevated: hexColorSchema.optional(),
    accentGold: hexColorSchema.optional(),
    accentAmber: hexColorSchema.optional(),
    accentPrimary: hexColorSchema.optional(),
    accentSuccess: hexColorSchema.optional(),
    textPrimary: hexColorSchema.optional(),
  })
  .default({});

export type EventContentConfig = z.infer<typeof eventContentSchema>;
export type EventSettingsConfig = z.infer<typeof eventSettingsSchema>;
export type ThemeOverridesConfig = z.infer<typeof themeOverridesSchema>;

/**
 * Safely parses `events.theme_overrides` JSONB from the database with defaults.
 */
export function parseThemeOverrides(raw: unknown): ThemeOverridesConfig {
  const parsed = themeOverridesSchema.safeParse(raw ?? {});
  if (parsed.success) {
    return parsed.data;
  }
  return {};
}

/**
 * Safely parses `events.content` JSONB from the database with defaults so malformed
 * JSONB can never crash the guest flow (`GEMINI.md` §7).
 */
export function parseEventContent(raw: unknown): EventContentConfig {
  const parsed = eventContentSchema.safeParse(raw ?? {});
  if (parsed.success) {
    return parsed.data;
  }
  return eventContentSchema.parse({});
}

/**
 * Safely parses `events.settings` JSONB from the database with defaults.
 */
export function parseEventSettings(raw: unknown): EventSettingsConfig {
  const parsed = eventSettingsSchema.safeParse(raw ?? {});
  if (parsed.success) {
    return parsed.data;
  }
  return eventSettingsSchema.parse({});
}
