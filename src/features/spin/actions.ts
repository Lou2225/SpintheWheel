"use server";

import type {
  DynamicEventConfig,
  InviteAccessState,
  PrizeTierItem,
  PublicWallEntry,
} from "@/features/spin/server-store";
import { checkServerRateLimit } from "@/lib/security/rate-limit";
import { verifyTurnstileToken } from "@/lib/security/turnstile";
import {
  repoExecuteSpin,
  repoGetPublicEventState,
  repoGetPublicWall,
  repoResolveInviteAccess,
  repoTrackAnalyticsEvent,
} from "@/lib/supabase/repository";
import { type AnalyticsEventPayload, analyticsEventSchema } from "@/lib/validation/analytics";
import { guestEntrySchema } from "@/lib/validation/entry";

export interface SpinActionSuccess {
  entry: PublicWallEntry;
  segmentIndex: number;
  landingJitter: number;
  idempotentReplay: boolean;
}

export type SpinActionResult = { ok: true; data: SpinActionSuccess } | { ok: false; error: string };

/**
 * Server Action: rate-limits, validates guest input with the shared strict Zod schema,
 * enforces one spin per invite and per GCash number, and returns the
 * server-selected `segmentIndex` for the 3D wheel to animate to (`GEMINI.md` §4 #1, #7, #8).
 */
export async function submitAndSpinAction(payload: {
  inviteCode: string;
  displayName: string;
  gcashNumber: string;
  guardianName?: string;
  consentGiven: boolean;
  turnstileToken?: string;
}): Promise<SpinActionResult> {
  const cleanCode = payload.inviteCode.trim().toUpperCase() || "VIP-2026";
  const allowed = await checkServerRateLimit({
    scope: "guest_spin",
    identifier: cleanCode,
    maxHits: 12,
    windowSeconds: 60,
  });

  if (!allowed) {
    return {
      ok: false,
      error: "Too many spin attempts. Please wait a moment and try again.",
    };
  }

  const turnstile = await verifyTurnstileToken(payload.turnstileToken);
  if (!turnstile.ok) {
    return {
      ok: false,
      error: turnstile.error ?? "Security verification failed. Please try again.",
    };
  }

  const parsed = guestEntrySchema.safeParse({
    displayName: payload.displayName,
    gcashNumber: payload.gcashNumber,
    guardianName: payload.guardianName,
    consentGiven: payload.consentGiven,
  });

  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return {
      ok: false,
      error: firstIssue?.message ?? "Invalid entry details.",
    };
  }

  return repoExecuteSpin({
    inviteCode: cleanCode,
    displayName: parsed.data.displayName,
    gcashNumber: parsed.data.gcashNumber,
    guardianName: parsed.data.guardianName,
  });
}

/**
 * Server Action: fetches the masked Winners Board entries from `public_wall` (`GEMINI.md` §4 #4, #5).
 */
export async function fetchPublicWallAction(): Promise<{
  ok: true;
  data: PublicWallEntry[];
}> {
  const entries = await repoGetPublicWall();
  return {
    ok: true,
    data: entries,
  };
}

/**
 * Server Action: fetches the active dynamic event configuration and active prize segments
 * so the 3D Roulette Wheel and Guest Flow reflect Admin changes immediately.
 */
export async function fetchPublicEventStateAction(eventId?: string): Promise<{
  ok: true;
  data: {
    event: DynamicEventConfig;
    prizes: PrizeTierItem[];
  };
}> {
  const state = await repoGetPublicEventState(eventId);
  return {
    ok: true,
    data: state,
  };
}

/**
 * Server Action: rate-limited lookup that resolves an invite code's lifecycle state
 * (`active`, `already_used`, `expired`, `revoked`, or `not_found`) on page load for `/s/[code]`.
 */
export async function fetchInviteAccessAction(rawCode: string): Promise<{
  ok: true;
  data: InviteAccessState;
}> {
  const allowed = await checkServerRateLimit({
    scope: "invite_lookup",
    maxHits: 30,
    windowSeconds: 60,
  });

  if (!allowed) {
    return {
      ok: true,
      data: {
        state: "not_found",
        codeDisplay: rawCode.trim().toUpperCase(),
      },
    };
  }

  const access = await repoResolveInviteAccess(rawCode);
  return {
    ok: true,
    data: access,
  };
}

/**
 * Server Action: records a strict, allowlisted, zero-PII first-party analytics event (`GEMINI.md` §4 #12).
 */
export async function trackAnalyticsEventAction(
  payload: AnalyticsEventPayload,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const allowed = await checkServerRateLimit({
    scope: "analytics_track",
    maxHits: 60,
    windowSeconds: 60,
  });
  if (!allowed) {
    return { ok: false, error: "Rate limited" };
  }

  const parsed = analyticsEventSchema.safeParse(payload);
  if (!parsed.success) {
    return { ok: false, error: "Invalid analytics event payload." };
  }

  await repoTrackAnalyticsEvent(parsed.data);
  return { ok: true };
}
