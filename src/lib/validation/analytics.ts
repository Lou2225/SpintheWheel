import { z } from "zod";

/**
 * Strict allowlist of first-party analytics event names (`GEMINI.md` §4 #12).
 * Never store PII (names, GCash numbers, raw IPs, or raw user-agent strings).
 */
export const ANALYTICS_EVENT_NAMES = [
  "invite_opened",
  "intro_skipped",
  "form_started",
  "form_submitted",
  "offline_queued",
  "spin_started",
  "spin_completed",
  "result_viewed",
  "wall_viewed",
] as const;

export const QUALITY_TIERS = ["high", "medium", "low", "reduced"] as const;
export const DEVICE_CLASSES = ["mobile", "tablet", "desktop"] as const;

export const analyticsEventSchema = z.object({
  eventId: z.string().uuid(),
  inviteId: z.string().uuid().nullable().optional(),
  name: z.enum(ANALYTICS_EVENT_NAMES),
  qualityTier: z.enum(QUALITY_TIERS).default("high"),
  deviceClass: z.enum(DEVICE_CLASSES).default("mobile"),
  loadMs: z.number().int().min(0).max(120_000).nullable().optional(),
  props: z
    .object({
      segmentIndex: z.number().int().min(0).max(32).optional(),
      locale: z.enum(["en", "fil"]).optional(),
    })
    .strict()
    .default({}),
});

export type AnalyticsEventPayload = z.infer<typeof analyticsEventSchema>;
