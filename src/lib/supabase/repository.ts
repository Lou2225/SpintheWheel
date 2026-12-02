import {
  type AdminParticipantRecord,
  type AnalyticsSummary,
  type AuditLogEntry,
  type DynamicEventConfig,
  type EventHistoryItem,
  type InviteAccessState,
  type InviteRecord,
  type PayoutStatus,
  type PrizeRewardType,
  type PrizeTierItem,
  type PublicWallEntry,
  createAdminInvite,
  createAdminInvitesBulk,
  deleteAdminInvite,
  editAdminParticipantDetails,
  executeServerAuthoritativeSpin,
  getAdminDashboardSnapshot,
  getPublicEventState,
  getServerWallEntries,
  regenerateAdminInvite,
  resolveInviteAccess,
  saveAdminPrizePool,
  updateAdminEventConfig,
  updateAdminInviteStatus,
  updateAdminParticipantPayout,
} from "@/features/spin/server-store";
import { formatPesos } from "@/lib/format";
import { maskGcash, normalizeGcash } from "@/lib/gcash";
import {
  formatInviteCode,
  generateInviteCode,
  hashInviteCode,
  maskInviteCode,
  normalizeInviteCode,
} from "@/lib/security/invite-code";
import { clampWheelSlots } from "@/lib/spin-math";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import type { AnalyticsEventPayload } from "@/lib/validation/analytics";
import {
  normalizeThemePresetId,
  parseEventContent,
  parseEventSettings,
} from "@/lib/validation/event-config";
import type { SupabaseClient } from "@supabase/supabase-js";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(value: string): boolean {
  return UUID_REGEX.test(value);
}

interface LocalizedRow {
  en?: unknown;
  fil?: unknown;
}

function toLocalizedPair(raw: unknown, fallbackEn: string): { en: string; fil: string } {
  if (raw && typeof raw === "object") {
    const rec = raw as LocalizedRow;
    const en = typeof rec.en === "string" && rec.en.trim() ? rec.en.trim() : fallbackEn;
    const fil = typeof rec.fil === "string" && rec.fil.trim() ? rec.fil.trim() : en;
    return { en, fil };
  }
  return { en: fallbackEn, fil: fallbackEn };
}

function toRewardType(raw: unknown): PrizeRewardType {
  if (raw === "cash" || raw === "item" || raw === "try_again" || raw === "no_prize") {
    return raw;
  }
  return "cash";
}

function toEventStatus(raw: unknown): DynamicEventConfig["status"] {
  if (raw === "draft" || raw === "live" || raw === "paused" || raw === "ended") {
    return raw;
  }
  return "live";
}

function toPayoutStatus(raw: unknown): PayoutStatus {
  if (raw === "pending" || raw === "sent" || raw === "failed" || raw === "void") {
    return raw;
  }
  return "pending";
}

interface EventRow {
  id: string;
  slug: string;
  status: string;
  theme_preset?: string | null;
  budget_cap_php: number;
  content: unknown;
  settings: unknown;
  ends_at: string | null;
  created_at?: string;
}

interface PrizeRow {
  id: string;
  event_id: string;
  reward_type?: string | null;
  label: unknown;
  tier_name: unknown;
  amount_php: number;
  weight: number | string;
  stock_total: number | null;
  stock_remaining: number | null;
  color: string;
  sort_order: number;
  is_active: boolean;
}

interface InviteRow {
  id: string;
  event_id: string;
  code_hash: string;
  code_hint?: string | null;
  nickname_hint: string | null;
  status: "unused" | "used" | "revoked";
  max_uses?: number | null;
  use_count?: number | null;
  expires_at: string | null;
  first_opened_at: string | null;
  used_at: string | null;
  created_at: string;
}

interface PublicWallRow {
  spin_id: string;
  display_name: string;
  gcash_masked: string;
  reward_type?: string | null;
  prize_label: unknown;
  prize_tier_name: unknown;
  amount_php: number | null;
  prize_color: string;
  spun_at: string;
}

interface FnSpinRpcResult {
  spinId: string;
  prizeId: string;
  rewardType?: string;
  segmentIndex: number;
  landingJitter: number | string;
  prizeLabel: unknown;
  prizeTierName: unknown;
  amountPhp: number | null;
  prizeColor: string;
  spunAtIso?: string;
  idempotentReplay: boolean;
}

function mapEventRow(row: EventRow): DynamicEventConfig {
  const content = parseEventContent(row.content);
  const settings = parseEventSettings(row.settings);
  return {
    id: row.id,
    slug: row.slug,
    status: toEventStatus(row.status),
    themePreset: normalizeThemePresetId(row.theme_preset),
    budgetCapPhp: Number(row.budget_cap_php) || 0,
    content: {
      title: { en: content.title.en, fil: content.title.fil ?? content.title.en },
      subtitle: { en: content.greeting.en, fil: content.greeting.fil ?? content.greeting.en },
      wallTitle: { en: content.wallTitle.en, fil: content.wallTitle.fil ?? content.wallTitle.en },
      resultHeadline: {
        en: content.resultHeadline.en,
        fil: content.resultHeadline.fil ?? content.resultHeadline.en,
      },
    },
    settings: {
      showAmounts: settings.showAmounts,
      soundsEnabled: settings.soundsEnabled,
      showGuardianField: settings.showGuardianField,
    },
    endsAtIso: row.ends_at ?? "",
  };
}

function mapPrizeRows(
  rows: PrizeRow[],
  wheelSlotsByPrizeId?: Record<string, number>,
): PrizeTierItem[] {
  let activeSegIdx = 0;
  return rows.map((row, idx) => {
    const segIdx = row.is_active ? activeSegIdx++ : idx;
    return {
      id: row.id,
      rewardType: toRewardType(row.reward_type),
      label: toLocalizedPair(row.label, "Prize Reward"),
      tierName: toLocalizedPair(row.tier_name, "Prize Tier"),
      amountPhp: Number(row.amount_php) || 0,
      weight: Number(row.weight) || 0,
      stockTotal: row.stock_total,
      stockRemaining: row.stock_remaining,
      wheelSlots: clampWheelSlots(wheelSlotsByPrizeId?.[row.id] ?? 1),
      color: row.color,
      sortOrder: row.sort_order,
      isActive: row.is_active,
      segmentIndex: segIdx,
    };
  });
}

function createBlankSupabaseEventConfig(): DynamicEventConfig {
  return {
    id: "",
    slug: "",
    status: "draft",
    themePreset: "studio-default",
    budgetCapPhp: 0,
    content: {
      title: { en: "", fil: "" },
      subtitle: { en: "", fil: "" },
      wallTitle: { en: "", fil: "" },
      resultHeadline: { en: "", fil: "" },
    },
    settings: {
      showAmounts: true,
      soundsEnabled: true,
      showGuardianField: true,
    },
    endsAtIso: "",
  };
}

function createEmptyAnalyticsSummary(): AnalyticsSummary {
  return {
    funnel: {
      invitesCreated: 0,
      invitesOpened: 0,
      entriesSubmitted: 0,
      spinsCompleted: 0,
    },
    budget: {
      budgetCapPhp: 0,
      totalAwardedPhp: 0,
      totalSentPhp: 0,
      totalPendingPhp: 0,
      remainingStockFinite: 0,
    },
    prizeDistribution: [],
    payoutCounts: { pending: 0, sent: 0, failed: 0, void: 0 },
    deviceTierMetrics: [
      { tier: "high", sessions: 0, avgLoadMs: 0 },
      { tier: "medium", sessions: 0, avgLoadMs: 0 },
      { tier: "low", sessions: 0, avgLoadMs: 0 },
      { tier: "reduced", sessions: 0, avgLoadMs: 0 },
    ],
  };
}

function slugifyEventTitle(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 42);
  const suffix = Math.random().toString(36).slice(2, 6);
  return `${base || "event"}-${suffix}`;
}

async function fetchActiveEventRow(
  service: SupabaseClient,
  selectedEventId?: string,
): Promise<EventRow | null> {
  if (selectedEventId && isUuid(selectedEventId)) {
    const { data: exactRow } = await service
      .from("events")
      .select(
        "id, slug, status, theme_preset, budget_cap_php, content, settings, ends_at, created_at",
      )
      .eq("id", selectedEventId)
      .maybeSingle();
    if (exactRow) {
      return exactRow as EventRow;
    }
  }

  const { data: liveRow } = await service
    .from("events")
    .select(
      "id, slug, status, theme_preset, budget_cap_php, content, settings, ends_at, created_at",
    )
    .eq("status", "live")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (liveRow) {
    return liveRow as EventRow;
  }

  const { data: latestRow } = await service
    .from("events")
    .select(
      "id, slug, status, theme_preset, budget_cap_php, content, settings, ends_at, created_at",
    )
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  return (latestRow as EventRow | null) ?? null;
}

async function fetchEventHistoryList(service: SupabaseClient): Promise<EventHistoryItem[]> {
  const [eventsRes, prizesRes, invitesRes, spinsRes] = await Promise.all([
    service
      .from("events")
      .select("id, slug, status, budget_cap_php, content, ends_at, created_at")
      .order("created_at", { ascending: false })
      .limit(50),
    service.from("prizes").select("id, event_id, reward_type, amount_php, is_active"),
    service.from("invites").select("id, event_id"),
    service.from("spins").select("id, event_id, prize_id, payout_status"),
  ]);

  const rawEvents = (eventsRes.data as EventRow[] | null) ?? [];
  const rawPrizes =
    (prizesRes.data as
      | {
          id: string;
          event_id: string;
          reward_type?: string | null;
          amount_php: number;
          is_active: boolean;
        }[]
      | null) ?? [];
  const rawInvites = (invitesRes.data as { id: string; event_id: string }[] | null) ?? [];
  const rawSpins =
    (spinsRes.data as
      | { id: string; event_id: string; prize_id: string; payout_status: string }[]
      | null) ?? [];

  const prizeLookup = new Map(rawPrizes.map((p) => [p.id, p]));

  return rawEvents.map((ev) => {
    const content = parseEventContent(ev.content);
    const evSpins = rawSpins.filter((s) => s.event_id === ev.id && s.payout_status !== "void");
    const totalAwardedPhp = evSpins.reduce((sum, spin) => {
      const pr = prizeLookup.get(spin.prize_id);
      if (!pr || toRewardType(pr.reward_type) !== "cash") return sum;
      return sum + (Number(pr.amount_php) || 0);
    }, 0);

    return {
      id: ev.id,
      slug: ev.slug,
      titleEn: content.title.en || ev.slug,
      status: toEventStatus(ev.status),
      budgetCapPhp: Number(ev.budget_cap_php) || 0,
      totalAwardedPhp,
      spinsCount: evSpins.length,
      invitesCount: rawInvites.filter((i) => i.event_id === ev.id).length,
      prizesCount: rawPrizes.filter((p) => p.event_id === ev.id && p.is_active).length,
      createdAtIso: ev.created_at ?? new Date().toISOString(),
      endsAtIso: ev.ends_at,
    };
  });
}

async function ensureActiveEventRow(
  service: SupabaseClient,
  initial?: Partial<DynamicEventConfig>,
  selectedEventId?: string,
): Promise<{ row: EventRow; created: boolean }> {
  const existing = await fetchActiveEventRow(service, selectedEventId);
  if (existing) {
    return { row: existing, created: false };
  }

  const titleEn = initial?.content?.title?.en?.trim() || "Untitled Event";
  const titleFil = initial?.content?.title?.fil?.trim() || titleEn;
  const subtitleEn =
    initial?.content?.subtitle?.en?.trim() || "Enter your details below to spin the 3D wheel.";
  const subtitleFil = initial?.content?.subtitle?.fil?.trim() || subtitleEn;
  const wallTitleEn = initial?.content?.wallTitle?.en?.trim() || "Winners Board";
  const wallTitleFil = initial?.content?.wallTitle?.fil?.trim() || wallTitleEn;
  const resultEn = initial?.content?.resultHeadline?.en?.trim() || "Congratulations!";
  const resultFil = initial?.content?.resultHeadline?.fil?.trim() || resultEn;

  const content = parseEventContent({
    title: { en: titleEn, fil: titleFil },
    greeting: { en: subtitleEn, fil: subtitleFil },
    wallTitle: { en: wallTitleEn, fil: wallTitleFil },
    resultHeadline: { en: resultEn, fil: resultFil },
  });

  const settings = parseEventSettings({
    showAmounts: initial?.settings?.showAmounts ?? true,
    soundsEnabled: initial?.settings?.soundsEnabled ?? true,
    showGuardianField: initial?.settings?.showGuardianField ?? true,
  });

  const slug = initial?.slug?.trim() || slugifyEventTitle(titleEn);
  const status = initial?.status ?? "draft";
  const themePreset = normalizeThemePresetId(initial?.themePreset ?? "studio-default");
  const budgetCapPhp = Math.max(0, Math.round(initial?.budgetCapPhp ?? 0));

  const { data: inserted, error } = await service
    .from("events")
    .insert({
      slug,
      status,
      theme_preset: themePreset,
      content,
      default_locale: "en",
      settings,
      budget_cap_php: budgetCapPhp,
      ends_at: initial?.endsAtIso || null,
    })
    .select(
      "id, slug, status, theme_preset, budget_cap_php, content, settings, ends_at, created_at",
    )
    .single();

  if (error || !inserted) {
    throw new Error(error?.message ?? "Failed to create event in Supabase.");
  }

  return { row: inserted as EventRow, created: true };
}

async function writeAuditLog(
  service: SupabaseClient,
  actorId: string | null,
  action: string,
  summary: string,
  extra: Record<string, unknown> = {},
): Promise<void> {
  await service.from("audit_log").insert({
    actor: actorId,
    action,
    payload: { summary, ...extra },
  });
}

function extractAuditEventId(payload: unknown): string | null {
  if (payload && typeof payload === "object") {
    const rec = payload as Record<string, unknown>;
    if (typeof rec.event_id === "string" && rec.event_id.trim()) {
      return rec.event_id.trim();
    }
  }
  return null;
}

function summarizeAuditPayload(action: string, payload: unknown): string {
  if (payload && typeof payload === "object") {
    const rec = payload as Record<string, unknown>;
    if (typeof rec.summary === "string" && rec.summary.trim()) {
      return rec.summary;
    }
    if (action === "guest_spin_completed" && typeof rec.amount_php === "number") {
      return `Guest spin completed (${formatPesos(rec.amount_php)})`;
    }
  }
  return action.replace(/_/g, " ");
}

function mapSpinErrorMessage(rawMessage: string): string {
  if (rawMessage.includes("INVITE_NOT_FOUND")) {
    return "This invite code was not found. Please check your link.";
  }
  if (rawMessage.includes("INVITE_REVOKED")) {
    return "This invite link has been revoked by the organizer.";
  }
  if (rawMessage.includes("INVITE_LIMIT_REACHED")) {
    return "All spots on this shared invite link have been claimed.";
  }
  if (rawMessage.includes("INVITE_EXPIRED")) {
    return "This invite link has expired. Please contact the organizer for a fresh link.";
  }
  if (rawMessage.includes("EVENT_NOT_LIVE")) {
    return "This event is currently paused or concluded.";
  }
  if (rawMessage.includes("NO_PRIZES_IN_STOCK") || rawMessage.includes("PRIZE_OUT_OF_STOCK_RACE")) {
    return "All prizes in stock have been claimed or the event budget cap has been reached.";
  }
  return "Unable to complete spin right now. Please try again in a moment.";
}

// ============================================================================
// Public / Guest Operations
// ============================================================================

export async function repoGetPublicEventState(eventId?: string): Promise<{
  event: DynamicEventConfig;
  prizes: PrizeTierItem[];
}> {
  if (!isSupabaseConfigured()) {
    return getPublicEventState();
  }
  const service = createSupabaseServiceClient();
  if (!service) {
    return getPublicEventState();
  }

  const eventRow = await fetchActiveEventRow(service, eventId);
  if (!eventRow) {
    return {
      event: createBlankSupabaseEventConfig(),
      prizes: [],
    };
  }

  const { data: prizeRows } = await service
    .from("prizes")
    .select(
      "id, event_id, reward_type, label, tier_name, amount_php, weight, stock_total, stock_remaining, color, sort_order, is_active",
    )
    .eq("event_id", eventRow.id)
    .eq("is_active", true)
    .order("sort_order", { ascending: true })
    .order("id", { ascending: true });

  const parsedSettings = parseEventSettings(eventRow.settings);
  return {
    event: mapEventRow(eventRow),
    prizes: mapPrizeRows(
      (prizeRows as PrizeRow[] | null) ?? [],
      parsedSettings.wheelSlotsByPrizeId,
    ),
  };
}

export async function repoGetPublicWall(eventId?: string): Promise<PublicWallEntry[]> {
  if (!isSupabaseConfigured()) {
    return getServerWallEntries();
  }
  const service = createSupabaseServiceClient();
  if (!service) {
    return getServerWallEntries();
  }

  // Scope the Winners Board to the requested event (or active live/latest event) so past/test events never mix in
  let targetEventId = eventId && isUuid(eventId) ? eventId : undefined;
  if (!targetEventId) {
    const activeEvent = await fetchActiveEventRow(service);
    targetEventId = activeEvent?.id;
  }

  // Guests ONLY ever read from `public_wall` (masked GCash, respects `showAmounts`, excludes `void`)
  let query = service
    .from("public_wall")
    .select(
      "spin_id, display_name, gcash_masked, reward_type, prize_label, prize_tier_name, amount_php, prize_color, spun_at",
    )
    .order("spun_at", { ascending: false })
    .limit(60);

  if (targetEventId) {
    query = query.eq("event_id", targetEventId);
  }

  const { data: rows } = await query;

  return ((rows as PublicWallRow[] | null) ?? []).map((row) => ({
    spinId: row.spin_id,
    displayName: row.display_name,
    gcashMasked: row.gcash_masked,
    rewardType: toRewardType(row.reward_type),
    prizeLabel: toLocalizedPair(row.prize_label, "Prize Reward"),
    prizeTierName: toLocalizedPair(row.prize_tier_name, "Prize Tier"),
    amountPhp: row.amount_php,
    prizeColor: row.prize_color,
    spunAtIso: row.spun_at,
  }));
}

export async function repoResolveInviteAccess(rawCode: string): Promise<InviteAccessState> {
  if (!isSupabaseConfigured()) {
    return resolveInviteAccess(rawCode);
  }
  const service = createSupabaseServiceClient();
  if (!service) {
    return resolveInviteAccess(rawCode);
  }

  const formattedCode = formatInviteCode(rawCode.trim() || "");
  const hashed = hashInviteCode(rawCode);

  const { data: inviteData } = await service
    .from("invites")
    .select(
      "id, event_id, code_hash, code_hint, nickname_hint, status, max_uses, use_count, expires_at, first_opened_at, used_at, created_at",
    )
    .eq("code_hash", hashed)
    .maybeSingle();

  const invite = inviteData as InviteRow | null;
  if (!invite) {
    return { state: "not_found", codeDisplay: formattedCode || rawCode.trim().toUpperCase() };
  }

  const eventRow = await fetchActiveEventRow(service, invite.event_id);
  if (!eventRow) {
    return { state: "not_found", codeDisplay: formattedCode || rawCode.trim().toUpperCase() };
  }

  const nicknameHint = invite.nickname_hint ?? "Guest Invitee";
  const maxUses = invite.max_uses === undefined ? 1 : invite.max_uses;
  const useCount = invite.use_count ?? (invite.status === "used" ? 1 : 0);
  const isMultiUse = maxUses === null || maxUses > 1;

  if (invite.status === "revoked") {
    return {
      state: "revoked",
      codeDisplay: formattedCode,
      nicknameHint,
    };
  }

  // For one-time invites, check if participant already completed a spin (idempotent replay)
  if (!isMultiUse) {
    const { data: participantRow } = await service
      .from("participants")
      .select("id, display_name, gcash_masked")
      .eq("invite_id", invite.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (participantRow) {
      const { data: spinRow } = await service
        .from("spins")
        .select("id, prize_id, segment_index, landing_jitter, spun_at")
        .eq("participant_id", participantRow.id)
        .maybeSingle();

      if (spinRow) {
        const { data: prizeRow } = await service
          .from("prizes")
          .select("reward_type, label, tier_name, amount_php, color")
          .eq("id", spinRow.prize_id)
          .maybeSingle();

        const settings = parseEventSettings(eventRow.settings);
        const rType = toRewardType(prizeRow?.reward_type);
        const amountPhp =
          rType === "cash" && settings.showAmounts ? Number(prizeRow?.amount_php ?? 0) : null;

        return {
          state: "already_used",
          eventId: eventRow.id,
          codeDisplay: formattedCode,
          nicknameHint,
          recordedSpin: {
            entry: {
              spinId: spinRow.id,
              displayName: participantRow.display_name,
              gcashMasked: participantRow.gcash_masked,
              rewardType: rType,
              prizeLabel: toLocalizedPair(prizeRow?.label, "Prize Reward"),
              prizeTierName: toLocalizedPair(prizeRow?.tier_name, "Prize Tier"),
              amountPhp,
              prizeColor: prizeRow?.color ?? "#E5B84B",
              spunAtIso: spinRow.spun_at,
            },
            prizeId: spinRow.prize_id,
            segmentIndex: spinRow.segment_index,
            landingJitter: Number(spinRow.landing_jitter) || 0,
            idempotentReplay: true,
          },
        };
      }
    }
  }

  const effectiveExpiry = invite.expires_at ?? eventRow.ends_at;
  if (effectiveExpiry && Date.now() >= new Date(effectiveExpiry).getTime()) {
    return {
      state: "expired",
      codeDisplay: formattedCode,
      nicknameHint,
      expiresAtIso: effectiveExpiry,
    };
  }

  if (invite.status === "used" || (maxUses !== null && useCount >= maxUses)) {
    return {
      state: "revoked",
      codeDisplay: formattedCode,
      nicknameHint,
    };
  }

  // Mark `first_opened_at` lazily for funnel telemetry
  if (!invite.first_opened_at) {
    await service
      .from("invites")
      .update({ first_opened_at: new Date().toISOString() })
      .eq("id", invite.id)
      .is("first_opened_at", null);
  }

  return {
    state: "active",
    eventId: eventRow.id,
    codeDisplay: formattedCode,
    nicknameHint,
    isOpenPreview: false,
    isMultiUse,
    maxUses,
    useCount,
    expiresAtIso: effectiveExpiry,
  };
}

export async function repoExecuteSpin(params: {
  inviteCode: string;
  displayName: string;
  gcashNumber: string;
  guardianName?: string;
}): Promise<
  | {
      ok: true;
      data: {
        entry: PublicWallEntry;
        prizeId?: string;
        segmentIndex: number;
        landingJitter: number;
        idempotentReplay: boolean;
      };
    }
  | { ok: false; error: string }
> {
  if (!isSupabaseConfigured()) {
    return executeServerAuthoritativeSpin(params);
  }
  const service = createSupabaseServiceClient();
  if (!service) {
    return executeServerAuthoritativeSpin(params);
  }

  const normalizedGcash = normalizeGcash(params.gcashNumber);
  const masked = maskGcash(normalizedGcash);
  const hashed = hashInviteCode(params.inviteCode);

  const { data: inviteData } = await service
    .from("invites")
    .select("id, event_id, status, max_uses, use_count, expires_at")
    .eq("code_hash", hashed)
    .maybeSingle();

  if (!inviteData) {
    return { ok: false, error: "This invite code was not found. Please check your link." };
  }

  if (inviteData.status === "revoked") {
    return { ok: false, error: "This invite link has been revoked." };
  }

  const eventRow = await fetchActiveEventRow(service, inviteData.event_id);
  if (!eventRow) {
    return { ok: false, error: "No active event is currently configured." };
  }
  if (eventRow.status !== "live") {
    return { ok: false, error: "This event is currently paused or concluded." };
  }

  const maxUses = inviteData.max_uses === undefined ? 1 : inviteData.max_uses;
  const useCount = inviteData.use_count ?? (inviteData.status === "used" ? 1 : 0);
  const isMultiUse = maxUses === null || maxUses > 1;

  // Resolve existing participant row (for idempotent replay or `try_again` bonus re-spin):
  // - One-time invite: look up by `invite_id`
  // - Multi-use group link: look up by `(event_id, normalizedGcash)` so each GCash still spins strictly once
  let existingParticipant: { id: string; display_name: string; gcash_masked: string } | null = null;
  if (!isMultiUse) {
    const { data } = await service
      .from("participants")
      .select("id, display_name, gcash_masked")
      .eq("invite_id", inviteData.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    existingParticipant = data;
  } else {
    const { data: privByGcash } = await service
      .from("participant_private")
      .select("participant_id")
      .eq("event_id", eventRow.id)
      .eq("gcash_number", normalizedGcash)
      .maybeSingle();

    if (privByGcash?.participant_id) {
      // Check if this GCash already completed a final spin
      const { data: existingSpinForGcash } = await service
        .from("spins")
        .select("id")
        .eq("participant_id", privByGcash.participant_id)
        .maybeSingle();

      if (existingSpinForGcash) {
        return {
          ok: false,
          error: "This GCash number has already completed a spin for this event.",
        };
      }

      // Otherwise this guest previously landed on `try_again` — reuse their participant row if same invite
      const { data: pendingPart } = await service
        .from("participants")
        .select("id, invite_id, display_name, gcash_masked")
        .eq("id", privByGcash.participant_id)
        .maybeSingle();

      if (pendingPart && pendingPart.invite_id === inviteData.id) {
        existingParticipant = {
          id: pendingPart.id,
          display_name: pendingPart.display_name,
          gcash_masked: pendingPart.gcash_masked,
        };
      }
    }
  }

  // Pre-validate expiry/capacity BEFORE inserting a brand-new participant so failed spins never orphan GCash rows
  if (!existingParticipant) {
    const effectiveExpiry = inviteData.expires_at ?? eventRow.ends_at;
    if (effectiveExpiry && Date.now() >= new Date(effectiveExpiry).getTime()) {
      return { ok: false, error: "This invite link has expired." };
    }
    if (inviteData.status === "used" || (maxUses !== null && useCount >= maxUses)) {
      return {
        ok: false,
        error: isMultiUse
          ? "All spots on this shared invite link have been claimed."
          : "This invite link has already been used.",
      };
    }
  }

  let targetParticipantId = existingParticipant?.id ?? null;
  let displayName = existingParticipant?.display_name ?? params.displayName;
  let gcashMasked = existingParticipant?.gcash_masked ?? masked;
  let createdParticipantId: string | null = null;

  if (!existingParticipant) {
    const { data: insertedParticipant, error: partErr } = await service
      .from("participants")
      .insert({
        event_id: eventRow.id,
        invite_id: inviteData.id,
        display_name: params.displayName,
        gcash_masked: masked,
      })
      .select("id, display_name, gcash_masked")
      .single();

    if (partErr || !insertedParticipant) {
      return { ok: false, error: "Unable to register entry. Please try again." };
    }

    const { error: privErr } = await service.from("participant_private").insert({
      participant_id: insertedParticipant.id,
      event_id: eventRow.id,
      gcash_number: normalizedGcash,
      guardian_name: params.guardianName?.trim() || null,
      consent_given: true,
      consent_at: new Date().toISOString(),
    });

    if (privErr) {
      // Clean up orphaned participant row if GCash uniqueness constraint rejected it
      await service.from("participants").delete().eq("id", insertedParticipant.id);
      if (privErr.code === "23505") {
        return {
          ok: false,
          error: "This GCash number has already completed a spin for this event.",
        };
      }
      return { ok: false, error: "Unable to verify GCash number. Please try again." };
    }

    createdParticipantId = insertedParticipant.id;
    targetParticipantId = insertedParticipant.id;
    displayName = insertedParticipant.display_name;
    gcashMasked = insertedParticipant.gcash_masked;
  }

  // Execute atomic, locked, idempotent Postgres `fn_spin` transaction
  const { data: rpcData, error: rpcErr } = await service.rpc("fn_spin", {
    p_invite_id: inviteData.id,
    p_participant_id: targetParticipantId,
  });

  if (rpcErr || !rpcData) {
    // Clean up newly-created participant row if `fn_spin` rejected (e.g. out of stock / budget cap / race)
    if (createdParticipantId) {
      await service.from("participants").delete().eq("id", createdParticipantId);
    }
    return { ok: false, error: mapSpinErrorMessage(rpcErr?.message ?? "") };
  }

  const spin = rpcData as FnSpinRpcResult;
  return {
    ok: true,
    data: {
      entry: {
        spinId: spin.spinId,
        displayName,
        gcashMasked,
        rewardType: toRewardType(spin.rewardType),
        prizeLabel: toLocalizedPair(spin.prizeLabel, "Prize Reward"),
        prizeTierName: toLocalizedPair(spin.prizeTierName, "Prize Tier"),
        amountPhp: spin.amountPhp,
        prizeColor: spin.prizeColor,
        spunAtIso: spin.spunAtIso ?? new Date().toISOString(),
      },
      prizeId: spin.prizeId,
      segmentIndex: spin.segmentIndex,
      landingJitter: Number(spin.landingJitter) || 0,
      idempotentReplay: Boolean(spin.idempotentReplay),
    },
  };
}

export async function repoTrackAnalyticsEvent(payload: AnalyticsEventPayload): Promise<void> {
  if (!isSupabaseConfigured()) {
    return;
  }
  const service = createSupabaseServiceClient();
  if (!service) {
    return;
  }

  await service.from("analytics_events").insert({
    event_id: payload.eventId,
    invite_id: payload.inviteId ?? null,
    name: payload.name,
    quality_tier: payload.qualityTier,
    device_class: payload.deviceClass,
    load_ms: payload.loadMs ?? null,
    props: payload.props,
  });
}

// ============================================================================
// Admin Operations (all called AFTER `requireAdminSession()` succeeds)
// ============================================================================

export async function repoGetAdminDashboardSnapshot(selectedEventId?: string): Promise<{
  event: DynamicEventConfig;
  events: EventHistoryItem[];
  prizes: PrizeTierItem[];
  invites: InviteRecord[];
  participants: AdminParticipantRecord[];
  auditLogs: AuditLogEntry[];
  analytics: AnalyticsSummary;
}> {
  if (!isSupabaseConfigured()) {
    return getAdminDashboardSnapshot();
  }
  const service = createSupabaseServiceClient();
  if (!service) {
    return getAdminDashboardSnapshot();
  }

  const [eventRow, eventHistory] = await Promise.all([
    fetchActiveEventRow(service, selectedEventId),
    fetchEventHistoryList(service),
  ]);

  if (!eventRow) {
    const { data: auditRows } = await service
      .from("audit_log")
      .select("id, action, payload, at")
      .order("at", { ascending: false })
      .limit(50);

    const mappedAuditLogs: AuditLogEntry[] = (
      (auditRows as { id: number; action: string; payload: unknown; at: string }[] | null) ?? []
    ).map((row) => ({
      id: String(row.id),
      action: row.action,
      summary: summarizeAuditPayload(row.action, row.payload),
      atIso: row.at,
    }));

    return {
      event: createBlankSupabaseEventConfig(),
      events: eventHistory,
      prizes: [],
      invites: [],
      participants: [],
      auditLogs: mappedAuditLogs,
      analytics: createEmptyAnalyticsSummary(),
    };
  }

  const [prizesRes, invitesRes, participantsRes, privateRes, spinsRes, auditRes, perfRes] =
    await Promise.all([
      service
        .from("prizes")
        .select(
          "id, event_id, reward_type, label, tier_name, amount_php, weight, stock_total, stock_remaining, color, sort_order, is_active",
        )
        .eq("event_id", eventRow.id)
        .order("sort_order", { ascending: true })
        .order("id", { ascending: true }),
      service
        .from("invites")
        .select(
          "id, event_id, code_hash, code_hint, nickname_hint, status, max_uses, use_count, expires_at, first_opened_at, used_at, created_at",
        )
        .eq("event_id", eventRow.id)
        .order("created_at", { ascending: false }),
      service
        .from("participants")
        .select("id, invite_id, display_name, gcash_masked")
        .eq("event_id", eventRow.id),
      service
        .from("participant_private")
        .select("participant_id, gcash_number, guardian_name")
        .eq("event_id", eventRow.id),
      service
        .from("spins")
        .select(
          "id, participant_id, prize_id, segment_index, landing_jitter, payout_status, payout_ref, paid_at, spun_at",
        )
        .eq("event_id", eventRow.id)
        .order("spun_at", { ascending: false }),
      service
        .from("audit_log")
        .select("id, action, payload, at")
        .order("at", { ascending: false })
        .limit(50),
      service
        .from("analytics_events")
        .select("quality_tier, load_ms")
        .eq("event_id", eventRow.id)
        .limit(1000),
    ]);

  const mappedEvent = mapEventRow(eventRow);
  const eventSettings = parseEventSettings(eventRow.settings);
  const mappedPrizes = mapPrizeRows(
    (prizesRes.data as PrizeRow[] | null) ?? [],
    eventSettings.wheelSlotsByPrizeId,
  );
  const prizeMap = new Map(mappedPrizes.map((p) => [p.id, p]));

  const rawInvites = (invitesRes.data as InviteRow[] | null) ?? [];
  const inviteMap = new Map(rawInvites.map((inv) => [inv.id, inv]));

  const mappedInvites: InviteRecord[] = rawInvites.map((inv) => ({
    id: inv.id,
    codeDisplay: inv.code_hint ?? `${inv.code_hash.slice(0, 4).toUpperCase()}-••••`,
    codeNormalized: inv.code_hash.slice(0, 8).toUpperCase(),
    codeHash: inv.code_hash,
    nicknameHint: inv.nickname_hint ?? "Guest Invitee",
    status: inv.status,
    maxUses: inv.max_uses === undefined ? 1 : inv.max_uses,
    useCount: inv.use_count ?? (inv.status === "used" ? 1 : 0),
    expiresAtIso: inv.expires_at,
    firstOpenedAtIso: inv.first_opened_at,
    usedAtIso: inv.used_at,
    createdAtIso: inv.created_at,
  }));

  const participantMap = new Map(
    (
      (participantsRes.data as
        | { id: string; invite_id: string; display_name: string; gcash_masked: string }[]
        | null) ?? []
    ).map((p) => [p.id, p]),
  );

  const privateMap = new Map(
    (
      (privateRes.data as
        | { participant_id: string; gcash_number: string; guardian_name: string | null }[]
        | null) ?? []
    ).map((p) => [p.participant_id, p]),
  );

  const rawSpins =
    (spinsRes.data as
      | {
          id: string;
          participant_id: string;
          prize_id: string;
          segment_index: number;
          landing_jitter: number | string;
          payout_status: string;
          payout_ref: string | null;
          paid_at: string | null;
          spun_at: string;
        }[]
      | null) ?? [];

  const mappedParticipants: AdminParticipantRecord[] = rawSpins.map((spin) => {
    const part = participantMap.get(spin.participant_id);
    const priv = privateMap.get(spin.participant_id);
    const inv = part ? inviteMap.get(part.invite_id) : undefined;
    const prize = prizeMap.get(spin.prize_id);

    return {
      spinId: spin.id,
      participantId: spin.participant_id,
      inviteCode: inv?.code_hint ?? "INVITE",
      displayName: part?.display_name ?? "Guest",
      gcashNumberFull: priv?.gcash_number ?? "09000000000",
      gcashMasked: part?.gcash_masked ?? maskGcash(priv?.gcash_number ?? "09000000000"),
      guardianName: priv?.guardian_name ?? "",
      prizeId: spin.prize_id,
      rewardType: prize?.rewardType ?? "cash",
      prizeLabel: prize?.label ?? { en: "Prize Reward", fil: "Prize Reward" },
      prizeTierName: prize?.tierName ?? { en: "Prize Tier", fil: "Prize Tier" },
      amountPhp: prize?.amountPhp ?? 0,
      prizeColor: prize?.color ?? "#E5B84B",
      segmentIndex: spin.segment_index,
      landingJitter: Number(spin.landing_jitter) || 0,
      payoutStatus: toPayoutStatus(spin.payout_status),
      payoutRef: spin.payout_ref ?? "",
      paidAtIso: spin.paid_at,
      spunAtIso: spin.spun_at,
    };
  });

  const mappedAuditLogs: AuditLogEntry[] = (
    (auditRes.data as { id: number; action: string; payload: unknown; at: string }[] | null) ?? []
  ).map((row) => ({
    id: String(row.id),
    action: row.action,
    summary: summarizeAuditPayload(row.action, row.payload),
    eventId: extractAuditEventId(row.payload),
    atIso: row.at,
  }));

  const validSpins = mappedParticipants.filter((p) => p.payoutStatus !== "void");
  const cashSpins = validSpins.filter((p) => (p.rewardType ?? "cash") === "cash");
  const totalAwardedPhp = cashSpins.reduce((sum, p) => sum + p.amountPhp, 0);
  const totalSentPhp = cashSpins
    .filter((p) => p.payoutStatus === "sent")
    .reduce((sum, p) => sum + p.amountPhp, 0);
  const totalPendingPhp = cashSpins
    .filter((p) => p.payoutStatus === "pending")
    .reduce((sum, p) => sum + p.amountPhp, 0);

  const remainingStockFinite = mappedPrizes
    .filter((p) => p.isActive && p.stockRemaining !== null)
    .reduce((sum, p) => sum + (p.stockRemaining ?? 0), 0);

  const tiers: readonly ("high" | "medium" | "low" | "reduced")[] = [
    "high",
    "medium",
    "low",
    "reduced",
  ];
  const perfRows =
    (perfRes.data as { quality_tier: string; load_ms: number | null }[] | null) ?? [];

  const deviceTierMetrics = tiers.map((tier) => {
    const matching = perfRows.filter((r) => r.quality_tier === tier);
    const withLoad = matching.filter((r) => typeof r.load_ms === "number");
    const avgLoadMs =
      withLoad.length > 0
        ? Math.round(withLoad.reduce((sum, r) => sum + (r.load_ms ?? 0), 0) / withLoad.length)
        : 0;
    return { tier, sessions: matching.length, avgLoadMs };
  });

  const analytics: AnalyticsSummary = {
    funnel: {
      invitesCreated: rawInvites.length,
      invitesOpened: rawInvites.filter((i) => i.first_opened_at !== null || i.status === "used")
        .length,
      entriesSubmitted: participantMap.size,
      spinsCompleted: validSpins.length,
    },
    budget: {
      budgetCapPhp: mappedEvent.budgetCapPhp,
      totalAwardedPhp,
      totalSentPhp,
      totalPendingPhp,
      remainingStockFinite,
    },
    prizeDistribution: mappedPrizes.map((p) => ({
      prizeId: p.id,
      rewardType: p.rewardType ?? "cash",
      label: p.tierName.en,
      color: p.color,
      amountPhp: p.amountPhp,
      winCount: validSpins.filter((s) => s.prizeId === p.id).length,
      stockRemaining: p.stockRemaining,
    })),
    payoutCounts: {
      pending: mappedParticipants.filter((p) => p.payoutStatus === "pending").length,
      sent: mappedParticipants.filter((p) => p.payoutStatus === "sent").length,
      failed: mappedParticipants.filter((p) => p.payoutStatus === "failed").length,
      void: mappedParticipants.filter((p) => p.payoutStatus === "void").length,
    },
    deviceTierMetrics,
  };

  return {
    event: mappedEvent,
    events: eventHistory,
    prizes: mappedPrizes,
    invites: mappedInvites,
    participants: mappedParticipants,
    auditLogs: mappedAuditLogs,
    analytics,
  };
}

export async function repoCreateAdminEvent(
  payload: Partial<DynamicEventConfig>,
  actorId: string | null,
): Promise<DynamicEventConfig> {
  if (!isSupabaseConfigured()) {
    return updateAdminEventConfig(payload);
  }
  const service = createSupabaseServiceClient();
  if (!service) {
    return updateAdminEventConfig(payload);
  }

  const titleEn = payload.content?.title?.en?.trim() || "Untitled Event";
  const titleFil = payload.content?.title?.fil?.trim() || titleEn;
  const subtitleEn =
    payload.content?.subtitle?.en?.trim() || "Enter your details below to spin the 3D wheel.";
  const subtitleFil = payload.content?.subtitle?.fil?.trim() || subtitleEn;
  const wallTitleEn = payload.content?.wallTitle?.en?.trim() || "Winners Board";
  const wallTitleFil = payload.content?.wallTitle?.fil?.trim() || wallTitleEn;
  const resultEn = payload.content?.resultHeadline?.en?.trim() || "Congratulations!";
  const resultFil = payload.content?.resultHeadline?.fil?.trim() || resultEn;

  const content = parseEventContent({
    title: { en: titleEn, fil: titleFil },
    greeting: { en: subtitleEn, fil: subtitleFil },
    wallTitle: { en: wallTitleEn, fil: wallTitleFil },
    resultHeadline: { en: resultEn, fil: resultFil },
  });

  const settings = parseEventSettings({
    showAmounts: payload.settings?.showAmounts ?? true,
    soundsEnabled: payload.settings?.soundsEnabled ?? true,
    showGuardianField: payload.settings?.showGuardianField ?? true,
  });

  const slug = slugifyEventTitle(titleEn);
  const status = payload.status ?? "draft";
  const themePreset = normalizeThemePresetId(payload.themePreset ?? "studio-default");
  const budgetCapPhp = Math.max(0, Math.round(payload.budgetCapPhp ?? 0));

  const { data: inserted, error } = await service
    .from("events")
    .insert({
      slug,
      status,
      theme_preset: themePreset,
      content,
      default_locale: "en",
      settings,
      budget_cap_php: budgetCapPhp,
      ends_at: payload.endsAtIso || null,
    })
    .select(
      "id, slug, status, theme_preset, budget_cap_php, content, settings, ends_at, created_at",
    )
    .single();

  if (error || !inserted) {
    throw new Error(error?.message ?? "Failed to create event.");
  }

  const mapped = mapEventRow(inserted as EventRow);
  await writeAuditLog(
    service,
    actorId,
    "event_created",
    `Created event '${mapped.content.title.en}' (Status: ${mapped.status.toUpperCase()}, Budget Cap: ${formatPesos(mapped.budgetCapPhp)})`,
    { event_id: mapped.id, status: mapped.status, budget_cap_php: mapped.budgetCapPhp },
  );
  return mapped;
}

export async function repoUpdateAdminEventConfig(
  payload: Partial<DynamicEventConfig>,
  actorId: string | null,
  selectedEventId?: string,
): Promise<DynamicEventConfig> {
  if (!isSupabaseConfigured()) {
    return updateAdminEventConfig(payload);
  }
  const service = createSupabaseServiceClient();
  if (!service) {
    return updateAdminEventConfig(payload);
  }

  const { row: eventRow, created } = await ensureActiveEventRow(service, payload, selectedEventId);
  if (created) {
    const mapped = mapEventRow(eventRow);
    await writeAuditLog(
      service,
      actorId,
      "event_created",
      `Created event '${mapped.content.title.en}' (Status: ${mapped.status.toUpperCase()}, Budget Cap: ${formatPesos(mapped.budgetCapPhp)})`,
      { event_id: eventRow.id, status: mapped.status, budget_cap_php: mapped.budgetCapPhp },
    );
    return mapped;
  }

  const currentContent = parseEventContent(eventRow.content);
  const currentSettings = parseEventSettings(eventRow.settings);

  const nextContent = parseEventContent({
    title: payload.content?.title ?? currentContent.title,
    greeting: payload.content?.subtitle ?? currentContent.greeting,
    wallTitle: payload.content?.wallTitle ?? currentContent.wallTitle,
    resultHeadline: payload.content?.resultHeadline ?? currentContent.resultHeadline,
  });

  const nextSettings = parseEventSettings({
    ...currentSettings,
    showAmounts: payload.settings?.showAmounts ?? currentSettings.showAmounts,
    soundsEnabled: payload.settings?.soundsEnabled ?? currentSettings.soundsEnabled,
    showGuardianField: payload.settings?.showGuardianField ?? currentSettings.showGuardianField,
  });

  const nextStatus = payload.status ?? toEventStatus(eventRow.status);
  const nextThemePreset =
    payload.themePreset !== undefined
      ? normalizeThemePresetId(payload.themePreset)
      : normalizeThemePresetId(eventRow.theme_preset);
  const nextBudgetCap = payload.budgetCapPhp ?? eventRow.budget_cap_php;

  const { data: updatedRow, error: updateError } = await service
    .from("events")
    .update({
      status: nextStatus,
      theme_preset: nextThemePreset,
      budget_cap_php: nextBudgetCap,
      content: nextContent,
      settings: nextSettings,
      ends_at:
        payload.endsAtIso !== undefined ? payload.endsAtIso.trim() || null : eventRow.ends_at,
      updated_at: new Date().toISOString(),
    })
    .eq("id", eventRow.id)
    .select("id, slug, status, theme_preset, budget_cap_php, content, settings, ends_at")
    .single();

  if (updateError) {
    throw new Error(updateError.message || "Failed to update event settings.");
  }

  await writeAuditLog(
    service,
    actorId,
    "event_config_updated",
    `Updated event '${nextContent.title.en}' (Status: ${nextStatus.toUpperCase()}, Scenery: ${nextThemePreset}, Budget Cap: ${formatPesos(nextBudgetCap)})`,
    {
      event_id: eventRow.id,
      status: nextStatus,
      theme_preset: nextThemePreset,
      budget_cap_php: nextBudgetCap,
    },
  );

  return mapEventRow((updatedRow as EventRow | null) ?? eventRow);
}

export async function repoSaveAdminPrizePool(
  prizes: PrizeTierItem[],
  actorId: string | null,
  selectedEventId?: string,
): Promise<PrizeTierItem[]> {
  if (!isSupabaseConfigured()) {
    return saveAdminPrizePool(prizes);
  }
  const service = createSupabaseServiceClient();
  if (!service) {
    return saveAdminPrizePool(prizes);
  }

  const { row: eventRow } = await ensureActiveEventRow(service, undefined, selectedEventId);

  const { data: existingRows } = await service
    .from("prizes")
    .select("id")
    .eq("event_id", eventRow.id);

  const existingIds = new Set(((existingRows as { id: string }[] | null) ?? []).map((r) => r.id));
  const retainedIds = new Set<string>();
  const nextWheelSlotsByPrizeId: Record<string, number> = {};

  const updatePromises: Promise<unknown>[] = [];
  const insertTasks: {
    rowPayload: Record<string, unknown>;
    clampedSlots: number;
  }[] = [];

  for (let idx = 0; idx < prizes.length; idx++) {
    const item = prizes[idx];
    if (!item) continue;
    const clampedSlots = clampWheelSlots(item.wheelSlots ?? 1);
    const rowPayload = {
      event_id: eventRow.id,
      reward_type: item.rewardType ?? "cash",
      label: item.label,
      tier_name: item.tierName,
      amount_php: Math.max(0, Math.round(item.amountPhp)),
      weight: Math.max(0, Number(item.weight)),
      stock_total: item.stockTotal,
      stock_remaining: item.stockRemaining,
      color: item.color,
      sort_order: idx,
      is_active: item.isActive,
    };

    if (isUuid(item.id) && existingIds.has(item.id)) {
      retainedIds.add(item.id);
      if (clampedSlots > 1) {
        nextWheelSlotsByPrizeId[item.id] = clampedSlots;
      }
      updatePromises.push(
        Promise.resolve(service.from("prizes").update(rowPayload).eq("id", item.id)),
      );
    } else {
      insertTasks.push({ rowPayload, clampedSlots });
    }
  }

  const insertPromise =
    insertTasks.length > 0
      ? service
          .from("prizes")
          .insert(insertTasks.map((t) => t.rowPayload))
          .select("id")
      : Promise.resolve({ data: [] as { id: string }[] });

  const [, insertResult] = await Promise.all([Promise.all(updatePromises), insertPromise]);
  const insertedRows = (insertResult.data as { id: string }[] | null) ?? [];
  for (let i = 0; i < insertedRows.length; i++) {
    const inserted = insertedRows[i];
    const task = insertTasks[i];
    if (inserted?.id) {
      retainedIds.add(inserted.id);
      if (task && task.clampedSlots > 1) {
        nextWheelSlotsByPrizeId[inserted.id] = task.clampedSlots;
      }
    }
  }

  // Persist wheelSlotsByPrizeId cleanly inside events.settings JSONB (zero DB migration)
  const currentSettings = parseEventSettings(eventRow.settings);
  const nextSettings = parseEventSettings({
    ...currentSettings,
    wheelSlotsByPrizeId: nextWheelSlotsByPrizeId,
  });

  const deleteTasks = [...existingIds]
    .filter((oldId) => !retainedIds.has(oldId))
    .map(async (oldId) => {
      const { error: delErr } = await service.from("prizes").delete().eq("id", oldId);
      if (delErr) {
        await service.from("prizes").update({ is_active: false, weight: 0 }).eq("id", oldId);
      }
    });

  await Promise.all([
    service
      .from("events")
      .update({ settings: nextSettings, updated_at: new Date().toISOString() })
      .eq("id", eventRow.id),
    ...deleteTasks,
  ]);

  const { data: refreshedRows } = await service
    .from("prizes")
    .select(
      "id, event_id, reward_type, label, tier_name, amount_php, weight, stock_total, stock_remaining, color, sort_order, is_active",
    )
    .eq("event_id", eventRow.id)
    .order("sort_order", { ascending: true })
    .order("id", { ascending: true });

  const mapped = mapPrizeRows((refreshedRows as PrizeRow[] | null) ?? [], nextWheelSlotsByPrizeId);
  await writeAuditLog(
    service,
    actorId,
    "prize_pool_updated",
    `Updated prize pool (${mapped.filter((p) => p.isActive).length} active wheel segments)`,
    { event_id: eventRow.id, count: mapped.length },
  );

  return mapped;
}

export async function repoCreateAdminInvite(
  params: {
    nicknameHint: string;
    expiresAtIso: string | null;
    customCode?: string;
    eventId?: string;
    maxUses?: number | null;
  },
  actorId: string | null,
): Promise<InviteRecord> {
  if (!isSupabaseConfigured()) {
    return createAdminInvite(params);
  }
  const service = createSupabaseServiceClient();
  if (!service) {
    return createAdminInvite(params);
  }

  const { row: eventRow } = await ensureActiveEventRow(service, undefined, params.eventId);

  // Generate >= 40-bit high-entropy code; store ONLY SHA-256 hash + masked hint in Postgres (`GEMINI.md` §4 #7)
  const rawCode = params.customCode?.trim()
    ? formatInviteCode(params.customCode)
    : generateInviteCode(10);
  const normalized = normalizeInviteCode(rawCode);
  const hashed = hashInviteCode(rawCode);
  const codeHint = maskInviteCode(rawCode);
  const nickname = params.nicknameHint.trim() || "Guest Invitee";
  const normalizedMaxUses =
    params.maxUses === null
      ? null
      : typeof params.maxUses === "number" && Number.isFinite(params.maxUses) && params.maxUses >= 1
        ? Math.floor(params.maxUses)
        : 1;

  const { data: inserted, error } = await service
    .from("invites")
    .insert({
      event_id: eventRow.id,
      code_hash: hashed,
      code_hint: codeHint,
      nickname_hint: nickname,
      status: "unused",
      max_uses: normalizedMaxUses,
      use_count: 0,
      expires_at: params.expiresAtIso,
    })
    .select("id, status, max_uses, use_count, expires_at, used_at, created_at")
    .single();

  if (error || !inserted) {
    throw new Error(error?.message ?? "Failed to create invite.");
  }

  const kindLabel =
    normalizedMaxUses === 1
      ? "one-time"
      : normalizedMaxUses === null
        ? "unlimited shared"
        : `${normalizedMaxUses}-use shared`;

  await writeAuditLog(
    service,
    actorId,
    "invite_generated",
    `Generated ${kindLabel} invite ${codeHint} for '${nickname}'`,
    {
      event_id: eventRow.id,
      invite_id: inserted.id,
      code_hint: codeHint,
      max_uses: normalizedMaxUses,
    },
  );

  // Plaintext `codeDisplay` is returned once in this action response for copy/QR pass generation.
  return {
    id: inserted.id,
    codeDisplay: rawCode,
    codeNormalized: normalized,
    codeHash: hashed,
    nicknameHint: nickname,
    status: inserted.status,
    maxUses: inserted.max_uses === undefined ? normalizedMaxUses : inserted.max_uses,
    useCount: inserted.use_count ?? 0,
    expiresAtIso: inserted.expires_at,
    firstOpenedAtIso: null,
    usedAtIso: inserted.used_at,
    createdAtIso: inserted.created_at,
  };
}

export async function repoCreateAdminInvitesBulk(
  params: { recipients: readonly string[]; expiresAtIso: string | null },
  actorId: string | null,
): Promise<InviteRecord[]> {
  if (!isSupabaseConfigured()) {
    return createAdminInvitesBulk(params);
  }
  const service = createSupabaseServiceClient();
  if (!service) {
    return createAdminInvitesBulk(params);
  }

  const cleanNames = params.recipients
    .map((n) => n.trim())
    .filter(Boolean)
    .slice(0, 50);
  if (cleanNames.length === 0) {
    return [];
  }

  const { row: eventRow } = await ensureActiveEventRow(service);

  const prepared = cleanNames.map((nickname) => {
    const rawCode = generateInviteCode(10);
    return {
      nickname,
      rawCode,
      normalized: normalizeInviteCode(rawCode),
      hashed: hashInviteCode(rawCode),
      codeHint: maskInviteCode(rawCode),
    };
  });

  const { data: insertedRows, error } = await service
    .from("invites")
    .insert(
      prepared.map((item) => ({
        event_id: eventRow.id,
        code_hash: item.hashed,
        code_hint: item.codeHint,
        nickname_hint: item.nickname,
        status: "unused",
        expires_at: params.expiresAtIso,
      })),
    )
    .select("id, code_hash, status, expires_at, first_opened_at, used_at, created_at");

  if (error || !insertedRows) {
    throw new Error(error?.message ?? "Failed to create bulk invites.");
  }

  const preparedByHash = new Map(prepared.map((p) => [p.hashed, p]));
  const records: InviteRecord[] = (
    insertedRows as {
      id: string;
      code_hash: string;
      status: "unused" | "used" | "revoked";
      expires_at: string | null;
      first_opened_at: string | null;
      used_at: string | null;
      created_at: string;
    }[]
  ).map((row) => {
    const orig = preparedByHash.get(row.code_hash);
    return {
      id: row.id,
      codeDisplay: orig?.rawCode ?? `${row.code_hash.slice(0, 4).toUpperCase()}-••••`,
      codeNormalized: orig?.normalized ?? row.code_hash.slice(0, 8).toUpperCase(),
      codeHash: row.code_hash,
      nicknameHint: orig?.nickname ?? "Guest Invitee",
      status: row.status,
      expiresAtIso: row.expires_at,
      firstOpenedAtIso: row.first_opened_at,
      usedAtIso: row.used_at,
      createdAtIso: row.created_at,
    };
  });

  await writeAuditLog(
    service,
    actorId,
    "invite_bulk_generated",
    `Generated ${records.length} one-time invites in bulk`,
    { event_id: eventRow.id, count: records.length },
  );

  return records;
}

export async function repoRegenerateAdminInvite(
  inviteId: string,
  actorId: string | null,
): Promise<InviteRecord | null> {
  if (!isSupabaseConfigured()) {
    return regenerateAdminInvite(inviteId);
  }
  const service = createSupabaseServiceClient();
  if (!service) {
    return regenerateAdminInvite(inviteId);
  }

  const { data: existing } = await service
    .from("invites")
    .select("id, nickname_hint, status, expires_at, used_at, created_at")
    .eq("id", inviteId)
    .maybeSingle();

  if (!existing || existing.status === "used") {
    return null;
  }

  const rawCode = generateInviteCode(10);
  const normalized = normalizeInviteCode(rawCode);
  const hashed = hashInviteCode(rawCode);
  const codeHint = maskInviteCode(rawCode);

  const { data: updated, error } = await service
    .from("invites")
    .update({
      code_hash: hashed,
      code_hint: codeHint,
      status: "unused",
      first_opened_at: null,
    })
    .eq("id", inviteId)
    .select("id, nickname_hint, status, expires_at, first_opened_at, used_at, created_at")
    .single();

  if (error || !updated) {
    return null;
  }

  await writeAuditLog(
    service,
    actorId,
    "invite_regenerated",
    `Regenerated invite link ${codeHint} for '${updated.nickname_hint ?? "Guest"}'`,
    { invite_id: updated.id, code_hint: codeHint },
  );

  return {
    id: updated.id,
    codeDisplay: rawCode,
    codeNormalized: normalized,
    codeHash: hashed,
    nicknameHint: updated.nickname_hint ?? "Guest Invitee",
    status: updated.status,
    expiresAtIso: updated.expires_at,
    firstOpenedAtIso: updated.first_opened_at,
    usedAtIso: updated.used_at,
    createdAtIso: updated.created_at,
  };
}

export async function repoDeleteAdminInvite(
  inviteId: string,
  actorId: string | null,
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!isSupabaseConfigured()) {
    const deleted = deleteAdminInvite(inviteId);
    return deleted ? { ok: true } : { ok: false, error: "Only unused invites can be deleted." };
  }
  const service = createSupabaseServiceClient();
  if (!service) {
    const deleted = deleteAdminInvite(inviteId);
    return deleted ? { ok: true } : { ok: false, error: "Only unused invites can be deleted." };
  }

  const { data: existing } = await service
    .from("invites")
    .select("id, code_hint, nickname_hint, status")
    .eq("id", inviteId)
    .maybeSingle();

  if (!existing) {
    return { ok: false, error: "Invite record not found." };
  }
  if (existing.status === "used") {
    return { ok: false, error: "Used invites cannot be deleted to preserve spin audit integrity." };
  }

  const { error } = await service.from("invites").delete().eq("id", inviteId);
  if (error) {
    return {
      ok: false,
      error: "This invite is linked to a participant record and cannot be deleted.",
    };
  }

  await writeAuditLog(
    service,
    actorId,
    "invite_deleted",
    `Deleted unused invite ${existing.code_hint ?? inviteId.slice(0, 8)} (${existing.nickname_hint ?? "Guest"})`,
    { invite_id: inviteId, code_hint: existing.code_hint },
  );

  return { ok: true };
}

export async function repoUpdateAdminInviteStatus(
  params: { inviteId: string; action: "revoke" | "restore" | "extend7d" },
  actorId: string | null,
): Promise<InviteRecord | null> {
  if (!isSupabaseConfigured()) {
    return updateAdminInviteStatus(params);
  }
  const service = createSupabaseServiceClient();
  if (!service) {
    return updateAdminInviteStatus(params);
  }

  const { data: existing } = await service
    .from("invites")
    .select("id, code_hash, code_hint, nickname_hint, status, expires_at, used_at, created_at")
    .eq("id", params.inviteId)
    .maybeSingle();

  if (!existing) {
    return null;
  }

  const patch: Record<string, unknown> = {};
  if (params.action === "revoke") {
    patch.status = "revoked";
  } else if (params.action === "restore") {
    patch.status = "unused";
  } else if (params.action === "extend7d") {
    const baseMs = existing.expires_at ? new Date(existing.expires_at).getTime() : Date.now();
    patch.expires_at = new Date(
      Math.max(Date.now(), baseMs) + 7 * 24 * 60 * 60 * 1000,
    ).toISOString();
    if (existing.status === "revoked") {
      patch.status = "unused";
    }
  }

  const { data: updated } = await service
    .from("invites")
    .update(patch)
    .eq("id", params.inviteId)
    .select(
      "id, code_hash, code_hint, nickname_hint, status, expires_at, first_opened_at, used_at, created_at",
    )
    .single();

  if (!updated) {
    return null;
  }

  const codeHint = updated.code_hint ?? `${updated.code_hash.slice(0, 4).toUpperCase()}-••••`;
  await writeAuditLog(
    service,
    actorId,
    `invite_${params.action}`,
    `Invite ${codeHint} (${updated.nickname_hint ?? "Guest"}) → ${params.action.toUpperCase()}`,
    { invite_id: updated.id, action: params.action },
  );

  return {
    id: updated.id,
    codeDisplay: codeHint,
    codeNormalized: updated.code_hash.slice(0, 8).toUpperCase(),
    codeHash: updated.code_hash,
    nicknameHint: updated.nickname_hint ?? "Guest Invitee",
    status: updated.status,
    expiresAtIso: updated.expires_at,
    firstOpenedAtIso: updated.first_opened_at ?? null,
    usedAtIso: updated.used_at,
    createdAtIso: updated.created_at,
  };
}

export async function repoUpdateAdminParticipantPayout(
  params: { spinId: string; payoutStatus: PayoutStatus; payoutRef?: string },
  actorId: string | null,
): Promise<AdminParticipantRecord | null> {
  if (!isSupabaseConfigured()) {
    return updateAdminParticipantPayout(params);
  }
  const service = createSupabaseServiceClient();
  if (!service) {
    return updateAdminParticipantPayout(params);
  }

  const { data: existingSpin } = await service
    .from("spins")
    .select("id, event_id, prize_id, payout_status")
    .eq("id", params.spinId)
    .maybeSingle();

  if (!existingSpin) {
    return null;
  }

  const patch: Record<string, unknown> = {
    payout_status: params.payoutStatus,
  };
  if (params.payoutRef !== undefined) {
    patch.payout_ref = params.payoutRef.trim();
  }
  if (params.payoutStatus === "sent") {
    patch.paid_at = new Date().toISOString();
  }

  const { data: updatedSpin } = await service
    .from("spins")
    .update(patch)
    .eq("id", params.spinId)
    .select("id, event_id")
    .maybeSingle();

  if (!updatedSpin) {
    return null;
  }

  // Restore finite prize stock when voiding a spin (or re-decrement if un-voiding)
  const prevStatus = existingSpin.payout_status as PayoutStatus;
  const transitioningToVoid = prevStatus !== "void" && params.payoutStatus === "void";
  const transitioningFromVoid = prevStatus === "void" && params.payoutStatus !== "void";
  if ((transitioningToVoid || transitioningFromVoid) && existingSpin.prize_id) {
    const { data: prizeRow } = await service
      .from("prizes")
      .select("id, stock_total, stock_remaining")
      .eq("id", existingSpin.prize_id)
      .maybeSingle();

    if (prizeRow && prizeRow.stock_remaining !== null) {
      const delta = transitioningToVoid ? 1 : -1;
      const nextRemaining = Math.max(
        0,
        prizeRow.stock_total !== null
          ? Math.min(Number(prizeRow.stock_total), Number(prizeRow.stock_remaining) + delta)
          : Number(prizeRow.stock_remaining) + delta,
      );
      await service.from("prizes").update({ stock_remaining: nextRemaining }).eq("id", prizeRow.id);
    }
  }

  const snap = await repoGetAdminDashboardSnapshot(updatedSpin.event_id);
  const matched = snap.participants.find((p) => p.spinId === params.spinId) ?? null;

  if (matched) {
    await writeAuditLog(
      service,
      actorId,
      `payout_${params.payoutStatus}`,
      `Marked ${matched.displayName} (${formatPesos(matched.amountPhp)}) as ${params.payoutStatus.toUpperCase()}${matched.payoutRef ? ` • Ref ${matched.payoutRef}` : ""}`,
      { spin_id: params.spinId, payout_status: params.payoutStatus, payout_ref: matched.payoutRef },
    );
  }

  return matched;
}

export async function repoEditAdminParticipantDetails(
  params: { spinId: string; displayName: string; gcashNumberFull: string },
  actorId: string | null,
): Promise<{ ok: true; data: AdminParticipantRecord } | { ok: false; error: string }> {
  if (!isSupabaseConfigured()) {
    const localUpdated = editAdminParticipantDetails(params);
    return localUpdated
      ? { ok: true, data: localUpdated }
      : { ok: false, error: "Participant record not found." };
  }
  const service = createSupabaseServiceClient();
  if (!service) {
    const localUpdated = editAdminParticipantDetails(params);
    return localUpdated
      ? { ok: true, data: localUpdated }
      : { ok: false, error: "Participant record not found." };
  }

  const { data: spinRow } = await service
    .from("spins")
    .select("participant_id, event_id")
    .eq("id", params.spinId)
    .maybeSingle();

  if (!spinRow) {
    return { ok: false, error: "Participant record not found." };
  }

  const normalized = normalizeGcash(params.gcashNumberFull);
  const masked = maskGcash(normalized);
  const cleanName = params.displayName.trim();

  // Update `participant_private` FIRST so UNIQUE(event_id, gcash_number) rejects collisions before mutating public masked number
  const { error: privErr } = await service
    .from("participant_private")
    .update({ gcash_number: normalized })
    .eq("participant_id", spinRow.participant_id);

  if (privErr) {
    if (privErr.code === "23505") {
      return {
        ok: false,
        error: "This GCash number is already registered to another participant in this event.",
      };
    }
    return { ok: false, error: "Unable to update participant GCash number. Please try again." };
  }

  const { error: partErr } = await service
    .from("participants")
    .update({ display_name: cleanName, gcash_masked: masked })
    .eq("id", spinRow.participant_id);

  if (partErr) {
    return { ok: false, error: "Unable to update participant display details. Please try again." };
  }

  // Never log full GCash numbers in audit logs (`GEMINI.md` §4 #4)
  await writeAuditLog(
    service,
    actorId,
    "participant_edited",
    `Updated participant details for '${cleanName}' (${masked})`,
    { event_id: spinRow.event_id, participant_id: spinRow.participant_id, gcash_masked: masked },
  );

  const snap = await repoGetAdminDashboardSnapshot(spinRow.event_id);
  const matched = snap.participants.find((p) => p.spinId === params.spinId);
  return matched
    ? { ok: true, data: matched }
    : { ok: false, error: "Participant record not found." };
}

/**
 * Deletes a non-live event (`draft`, `paused`, or `ended`) and all its scoped records
 * in FK-safe order (`spins` -> `participants` -> `invites` -> `prizes` -> `analytics_events` -> `events`),
 * writing an `event_deleted` entry to `audit_log`.
 */
export async function repoDeleteAdminEvent(
  eventId: string,
  actorId: string | null,
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      error: "Deleting events requires a connected Supabase database.",
    };
  }
  const service = createSupabaseServiceClient();
  if (!service) {
    return { ok: false, error: "Database service unavailable." };
  }
  if (!isUuid(eventId)) {
    return { ok: false, error: "Invalid event identifier." };
  }

  const { data: ev } = await service
    .from("events")
    .select("id, slug, status, content")
    .eq("id", eventId)
    .maybeSingle();

  if (!ev) {
    return { ok: false, error: "Event not found." };
  }
  if (ev.status === "live") {
    return {
      ok: false,
      error: "Pause or end this event before deleting it.",
    };
  }

  const parsedContent = parseEventContent(ev.content);
  const title = parsedContent.title.en || ev.slug;

  // Delete children in strict FK order (`participants.invite_id` has `on delete restrict`)
  await service.from("spins").delete().eq("event_id", eventId);
  await service.from("participants").delete().eq("event_id", eventId);
  await service.from("invites").delete().eq("event_id", eventId);
  await service.from("prizes").delete().eq("event_id", eventId);
  await service.from("analytics_events").delete().eq("event_id", eventId);

  const { error: delErr } = await service.from("events").delete().eq("id", eventId);
  if (delErr) {
    return { ok: false, error: "Unable to delete event right now. Please try again." };
  }

  await writeAuditLog(service, actorId, "event_deleted", `Deleted event '${title}' (${ev.slug})`, {
    event_id: eventId,
    slug: ev.slug,
  });

  return { ok: true };
}
