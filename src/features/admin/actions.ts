"use server";

import {
  type AdminParticipantRecord,
  type AnalyticsSummary,
  type AuditLogEntry,
  type DynamicEventConfig,
  type EventHistoryItem,
  type InviteRecord,
  type PayoutStatus,
  type PrizeTierItem,
  getServerAdminPasscode,
  updateServerAdminPasscode,
} from "@/features/spin/server-store";
import { isValidGcash } from "@/lib/gcash";
import {
  type AdminAuthStatus,
  clearLocalAdminSessionCookie,
  getAdminAuthStatus,
  requireAdminSession,
  setLocalAdminSessionCookie,
} from "@/lib/security/admin-session";
import { checkServerRateLimit } from "@/lib/security/rate-limit";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import {
  repoCreateAdminEvent,
  repoCreateAdminInvite,
  repoCreateAdminInvitesBulk,
  repoDeleteAdminInvite,
  repoEditAdminParticipantDetails,
  repoGetAdminDashboardSnapshot,
  repoRegenerateAdminInvite,
  repoSaveAdminPrizePool,
  repoUpdateAdminEventConfig,
  repoUpdateAdminInviteStatus,
  repoUpdateAdminParticipantPayout,
} from "@/lib/supabase/repository";
import { createSupabaseServerClient, createSupabaseServiceClient } from "@/lib/supabase/server";
import { personNameSchema } from "@/lib/validation/entry";
import { z } from "zod";

export interface AdminDashboardSnapshot {
  event: DynamicEventConfig;
  events: EventHistoryItem[];
  prizes: PrizeTierItem[];
  invites: InviteRecord[];
  participants: AdminParticipantRecord[];
  auditLogs: AuditLogEntry[];
  analytics: AnalyticsSummary;
}

const adminEmailSchema = z.string().trim().email("Please enter a valid admin email address.");
const adminOtpSchema = z
  .string()
  .trim()
  .regex(/^\d{6,8}$/, "Please enter the 6-digit verification code from your email.");

/**
 * Returns the current server-verified Admin auth mode & session status.
 */
export async function getAdminAuthStatusAction(): Promise<{
  ok: true;
  data: AdminAuthStatus;
}> {
  const status = await getAdminAuthStatus();
  return { ok: true, data: status };
}

/**
 * Local dev fallback auth: verifies `ADMIN_PASSCODE` and sets a signed `httpOnly` cookie
 * when Supabase credentials are not yet configured.
 */
export async function verifyAdminPasscodeAction(
  passcode: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (isSupabaseConfigured()) {
    return {
      ok: false,
      error: "Passcode login is disabled when Supabase Auth is active. Sign in with Email OTP.",
    };
  }

  const allowed = await checkServerRateLimit({
    scope: "admin_passcode_login",
    maxHits: 10,
    windowSeconds: 300,
  });
  if (!allowed) {
    return {
      ok: false,
      error: "Too many login attempts. Please wait a few minutes and try again.",
    };
  }

  const expected = getServerAdminPasscode();
  if (passcode.trim() !== expected) {
    return {
      ok: false,
      error: "Invalid admin passcode. Please try again.",
    };
  }

  await setLocalAdminSessionCookie();
  return { ok: true };
}

/**
 * Supabase Admin Auth Step 1: sends an Email OTP / Magic Link to an organizer email.
 */
export async function sendAdminOtpAction(
  email: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase Auth is not configured in this environment." };
  }

  const parsed = adminEmailSchema.safeParse(email);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid email address." };
  }

  const allowed = await checkServerRateLimit({
    scope: "admin_otp_send",
    identifier: parsed.data.toLowerCase(),
    maxHits: 5,
    windowSeconds: 300,
  });
  if (!allowed) {
    return { ok: false, error: "Too many code requests. Please wait a few minutes." };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return { ok: false, error: "Supabase client unavailable." };
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://localhost:3000";
  const { error } = await supabase.auth.signInWithOtp({
    email: parsed.data,
    options: {
      shouldCreateUser: false,
      emailRedirectTo: `${appUrl}/auth/callback`,
    },
  });

  if (error) {
    return { ok: false, error: "Unable to send verification code. Check your admin account." };
  }

  return { ok: true };
}

/**
 * Supabase Admin Auth Step 2: verifies the 6-digit Email OTP and asserts membership
 * in the `public.admins` allowlist (`GEMINI.md` §4 #10).
 */
export async function verifyAdminOtpAction(payload: {
  email: string;
  token: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase Auth is not configured in this environment." };
  }

  const emailParsed = adminEmailSchema.safeParse(payload.email);
  if (!emailParsed.success) {
    return { ok: false, error: emailParsed.error.issues[0]?.message ?? "Invalid email address." };
  }

  const otpParsed = adminOtpSchema.safeParse(payload.token);
  if (!otpParsed.success) {
    return { ok: false, error: otpParsed.error.issues[0]?.message ?? "Invalid 6-digit code." };
  }

  const supabase = await createSupabaseServerClient();
  const service = createSupabaseServiceClient();
  if (!supabase || !service) {
    return { ok: false, error: "Supabase client unavailable." };
  }

  const { data, error } = await supabase.auth.verifyOtp({
    email: emailParsed.data,
    token: otpParsed.data,
    type: "email",
  });

  if (error || !data.user) {
    return { ok: false, error: "Invalid or expired verification code." };
  }

  const { data: adminRow } = await service
    .from("admins")
    .select("user_id")
    .eq("user_id", data.user.id)
    .maybeSingle();

  if (!adminRow) {
    await supabase.auth.signOut();
    return {
      ok: false,
      error: "This account is not in the authorized admins allowlist.",
    };
  }

  return { ok: true };
}

/**
 * Signs out of Supabase Auth (if configured) and clears any local admin session cookie.
 */
export async function signOutAdminAction(): Promise<{ ok: true }> {
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
  }
  await clearLocalAdminSessionCookie();
  return { ok: true };
}

export async function updateAdminPasscodeAction(payload: {
  currentPasscode: string;
  newPasscode: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const auth = await requireAdminSession();
  if (!auth.ok) {
    return auth;
  }

  if (isSupabaseConfigured()) {
    return {
      ok: false,
      error: "Passcode rotation is only used in local mode. Manage credentials in Supabase Auth.",
    };
  }

  const expected = getServerAdminPasscode();
  if (payload.currentPasscode.trim() !== expected) {
    return {
      ok: false,
      error: "Current passcode is incorrect.",
    };
  }
  const cleanNew = payload.newPasscode.trim();
  if (cleanNew.length < 4 || cleanNew.length > 32) {
    return {
      ok: false,
      error: "New passcode must be between 4 and 32 characters.",
    };
  }
  updateServerAdminPasscode(cleanNew);
  return { ok: true };
}

export async function fetchAdminDashboardAction(
  eventId?: string,
): Promise<{ ok: true; data: AdminDashboardSnapshot } | { ok: false; error: string }> {
  const auth = await requireAdminSession();
  if (!auth.ok) {
    return auth;
  }

  const snapshot = await repoGetAdminDashboardSnapshot(eventId);
  return {
    ok: true,
    data: snapshot,
  };
}

export async function createAdminEventAction(
  payload: Partial<DynamicEventConfig>,
): Promise<{ ok: true; data: DynamicEventConfig } | { ok: false; error: string }> {
  const auth = await requireAdminSession();
  if (!auth.ok) {
    return auth;
  }

  const titleEn = payload.content?.title?.en?.trim() ?? "";
  if (titleEn.length < 2) {
    return { ok: false, error: "Please enter an event title (at least 2 characters)." };
  }
  if (payload.budgetCapPhp !== undefined && payload.budgetCapPhp < 0) {
    return { ok: false, error: "Budget cap must be a non-negative peso amount." };
  }

  try {
    const created = await repoCreateAdminEvent(payload, auth.actorId);
    return { ok: true, data: created };
  } catch {
    return { ok: false, error: "Unable to create event right now. Please try again." };
  }
}

export async function updateAdminEventConfigAction(
  payload: Partial<DynamicEventConfig>,
  eventId?: string,
): Promise<{ ok: true; data: DynamicEventConfig } | { ok: false; error: string }> {
  const auth = await requireAdminSession();
  if (!auth.ok) {
    return auth;
  }

  if (payload.budgetCapPhp !== undefined && payload.budgetCapPhp < 0) {
    return { ok: false, error: "Budget cap must be a non-negative peso amount." };
  }
  const updated = await repoUpdateAdminEventConfig(payload, auth.actorId, eventId);
  return { ok: true, data: updated };
}

export async function saveAdminPrizePoolAction(
  prizes: PrizeTierItem[],
  eventId?: string,
): Promise<{ ok: true; data: PrizeTierItem[] } | { ok: false; error: string }> {
  const auth = await requireAdminSession();
  if (!auth.ok) {
    return auth;
  }

  const active = prizes.filter((p) => p.isActive);
  if (active.length < 2) {
    return {
      ok: false,
      error: "The 3D Wheel requires at least 2 active prize segments.",
    };
  }
  const hasPositiveChance = active.some((p) => p.weight > 0);
  if (!hasPositiveChance) {
    return {
      ok: false,
      error: "At least one active prize segment must have a win chance greater than 0%.",
    };
  }
  const saved = await repoSaveAdminPrizePool(prizes, auth.actorId, eventId);
  return { ok: true, data: saved };
}

export async function createAdminInviteAction(payload: {
  nicknameHint: string;
  expiresAtIso: string | null;
  customCode?: string;
  eventId?: string;
}): Promise<{ ok: true; data: InviteRecord } | { ok: false; error: string }> {
  const auth = await requireAdminSession();
  if (!auth.ok) {
    return auth;
  }

  if (payload.customCode?.trim()) {
    const clean = payload.customCode
      .trim()
      .toUpperCase()
      .replace(/[\s\-]/g, "");
    if (clean.length < 6 || clean.length > 12 || !/^[A-Z0-9]+$/.test(clean)) {
      return { ok: false, error: "Custom invite code must be 6–12 letters or numbers." };
    }
  }

  try {
    const created = await repoCreateAdminInvite(payload, auth.actorId);
    return { ok: true, data: created };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (/duplicate|unique/i.test(msg)) {
      return { ok: false, error: "That invite code already exists. Shuffle or pick another code." };
    }
    return { ok: false, error: "Unable to create invite code. Please try again." };
  }
}

export async function createAdminInvitesBulkAction(payload: {
  recipients: string[];
  expiresAtIso: string | null;
}): Promise<{ ok: true; data: InviteRecord[] } | { ok: false; error: string }> {
  const auth = await requireAdminSession();
  if (!auth.ok) {
    return auth;
  }

  const cleanNames = payload.recipients.map((name) => name.trim()).filter(Boolean);
  if (cleanNames.length === 0) {
    return { ok: false, error: "Please enter at least one recipient name." };
  }
  if (cleanNames.length > 50) {
    return { ok: false, error: "You can generate up to 50 invite links per batch." };
  }

  try {
    const created = await repoCreateAdminInvitesBulk(
      { recipients: cleanNames, expiresAtIso: payload.expiresAtIso },
      auth.actorId,
    );
    return { ok: true, data: created };
  } catch {
    return { ok: false, error: "Unable to generate bulk invites. Please try again." };
  }
}

export async function regenerateAdminInviteAction(
  inviteId: string,
): Promise<{ ok: true; data: InviteRecord } | { ok: false; error: string }> {
  const auth = await requireAdminSession();
  if (!auth.ok) {
    return auth;
  }

  const regenerated = await repoRegenerateAdminInvite(inviteId, auth.actorId);
  if (!regenerated) {
    return {
      ok: false,
      error: "Unable to regenerate this invite. Used invites cannot be regenerated.",
    };
  }
  return { ok: true, data: regenerated };
}

export async function deleteAdminInviteAction(
  inviteId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const auth = await requireAdminSession();
  if (!auth.ok) {
    return auth;
  }

  return repoDeleteAdminInvite(inviteId, auth.actorId);
}

export async function updateAdminInviteStatusAction(payload: {
  inviteId: string;
  action: "revoke" | "restore" | "extend7d";
}): Promise<{ ok: true; data: InviteRecord } | { ok: false; error: string }> {
  const auth = await requireAdminSession();
  if (!auth.ok) {
    return auth;
  }

  const updated = await repoUpdateAdminInviteStatus(payload, auth.actorId);
  if (!updated) {
    return { ok: false, error: "Invite record not found." };
  }
  return { ok: true, data: updated };
}

export async function updateAdminParticipantPayoutAction(payload: {
  spinId: string;
  payoutStatus: PayoutStatus;
  payoutRef?: string;
}): Promise<{ ok: true; data: AdminParticipantRecord } | { ok: false; error: string }> {
  const auth = await requireAdminSession();
  if (!auth.ok) {
    return auth;
  }

  const updated = await repoUpdateAdminParticipantPayout(payload, auth.actorId);
  if (!updated) {
    return { ok: false, error: "Participant spin record not found." };
  }
  return { ok: true, data: updated };
}

export async function editAdminParticipantAction(payload: {
  spinId: string;
  displayName: string;
  gcashNumberFull: string;
}): Promise<{ ok: true; data: AdminParticipantRecord } | { ok: false; error: string }> {
  const auth = await requireAdminSession();
  if (!auth.ok) {
    return auth;
  }

  const nameParsed = personNameSchema.safeParse(payload.displayName);
  if (!nameParsed.success) {
    return { ok: false, error: "Please enter a valid participant name (2–50 letters)." };
  }
  if (!isValidGcash(payload.gcashNumberFull)) {
    return {
      ok: false,
      error: "Please enter a valid 11-digit Philippine GCash number starting with 09.",
    };
  }
  const updated = await repoEditAdminParticipantDetails(
    {
      spinId: payload.spinId,
      displayName: nameParsed.data,
      gcashNumberFull: payload.gcashNumberFull,
    },
    auth.actorId,
  );
  if (!updated) {
    return { ok: false, error: "Participant record not found." };
  }
  return { ok: true, data: updated };
}
