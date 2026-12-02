import { formatPesos } from "@/lib/format";
import { maskGcash, normalizeGcash } from "@/lib/gcash";
import {
  formatInviteCode,
  generateInviteCode,
  hashInviteCode,
  normalizeInviteCode,
} from "@/lib/security/invite-code";
import { type WeightedPrizeCandidate, clampWheelSlots, selectWeightedPrize } from "@/lib/spin-math";
import { type BuiltInSceneryId, normalizeBuiltInSceneryId } from "@/themes";

export type PrizeRewardType = "cash" | "item" | "try_again" | "no_prize";

export interface PrizeTierItem extends WeightedPrizeCandidate {
  rewardType?: PrizeRewardType;
  label: { en: string; fil: string };
  tierName: { en: string; fil: string };
  amountPhp: number;
  stockTotal: number | null;
  /** Number of visual copies of this prize distributed around the wheel (1–6, default 1) */
  wheelSlots?: number;
  color: string;
  sortOrder: number;
}

export interface DynamicEventConfig {
  id: string;
  slug: string;
  status: "draft" | "live" | "paused" | "ended";
  themePreset: BuiltInSceneryId;
  budgetCapPhp: number;
  content: {
    title: { en: string; fil: string };
    subtitle: { en: string; fil: string };
    wallTitle: { en: string; fil: string };
    resultHeadline: { en: string; fil: string };
  };
  settings: {
    showAmounts: boolean;
    soundsEnabled: boolean;
    showGuardianField: boolean;
  };
  endsAtIso: string;
}

export interface EventHistoryItem {
  id: string;
  slug: string;
  titleEn: string;
  status: DynamicEventConfig["status"];
  budgetCapPhp: number;
  totalAwardedPhp: number;
  spinsCount: number;
  invitesCount: number;
  prizesCount: number;
  createdAtIso: string;
  endsAtIso: string | null;
}

export interface InviteRecord {
  id: string;
  codeDisplay: string;
  codeNormalized: string;
  codeHash: string;
  nicknameHint: string;
  status: "unused" | "used" | "revoked";
  /** `1` = one-time invite (default); `N > 1` = capped group link; `null` = unlimited group link */
  maxUses?: number | null;
  /** Number of completed final spins claimed via this invite link */
  useCount?: number;
  expiresAtIso: string | null;
  firstOpenedAtIso?: string | null;
  usedAtIso: string | null;
  createdAtIso: string;
}

export type InviteAccessState =
  | {
      state: "active";
      eventId?: string;
      codeDisplay: string;
      nicknameHint: string;
      isOpenPreview: boolean;
      isMultiUse?: boolean;
      maxUses?: number | null;
      useCount?: number;
      expiresAtIso: string | null;
    }
  | {
      state: "already_used";
      eventId?: string;
      codeDisplay: string;
      nicknameHint: string;
      recordedSpin: {
        entry: PublicWallEntry;
        prizeId?: string;
        segmentIndex: number;
        landingJitter: number;
        idempotentReplay: true;
      };
    }
  | {
      state: "expired";
      codeDisplay: string;
      nicknameHint: string;
      expiresAtIso: string;
    }
  | {
      state: "revoked";
      codeDisplay: string;
      nicknameHint: string;
    }
  | {
      state: "not_found";
      codeDisplay: string;
    };

export type PayoutStatus = "pending" | "sent" | "failed" | "void";

export interface AdminParticipantRecord {
  spinId: string;
  participantId: string;
  inviteCode: string;
  displayName: string;
  /** Admin-only full GCash number (RA 10173 protected — never sent to public wall) */
  gcashNumberFull: string;
  gcashMasked: string;
  guardianName: string;
  prizeId: string;
  rewardType?: PrizeRewardType;
  prizeLabel: { en: string; fil: string };
  prizeTierName: { en: string; fil: string };
  amountPhp: number;
  prizeColor: string;
  segmentIndex: number;
  landingJitter: number;
  payoutStatus: PayoutStatus;
  payoutRef: string;
  paidAtIso: string | null;
  spunAtIso: string;
}

export interface PublicWallEntry {
  spinId: string;
  displayName: string;
  gcashMasked: string;
  rewardType?: PrizeRewardType;
  prizeLabel: { en: string; fil: string };
  prizeTierName: { en: string; fil: string };
  amountPhp: number | null;
  prizeColor: string;
  spunAtIso: string;
}

export interface AuditLogEntry {
  id: string;
  action: string;
  summary: string;
  eventId?: string | null;
  atIso: string;
}

export interface AnalyticsSummary {
  funnel: {
    invitesCreated: number;
    invitesOpened: number;
    entriesSubmitted: number;
    spinsCompleted: number;
  };
  budget: {
    budgetCapPhp: number;
    totalAwardedPhp: number;
    totalSentPhp: number;
    totalPendingPhp: number;
    remainingStockFinite: number;
  };
  prizeDistribution: {
    prizeId: string;
    rewardType: PrizeRewardType;
    label: string;
    color: string;
    amountPhp: number;
    winCount: number;
    stockRemaining: number | null;
  }[];
  payoutCounts: {
    pending: number;
    sent: number;
    failed: number;
    void: number;
  };
  deviceTierMetrics: {
    tier: "high" | "medium" | "low" | "reduced";
    sessions: number;
    avgLoadMs: number;
  }[];
}

export const DEFAULT_EVENT_PRIZES: readonly PrizeTierItem[] = [
  {
    id: "prize-1000",
    segmentIndex: 0,
    sortOrder: 0,
    rewardType: "cash",
    label: { en: "₱ 1,000 Grand Prize", fil: "₱ 1,000 Grand Prize" },
    tierName: { en: "Platinum Tier", fil: "Platinum Tier" },
    amountPhp: 1000,
    weight: 5,
    stockTotal: 1,
    stockRemaining: 1,
    color: "#E5B84B",
    isActive: true,
  },
  {
    id: "prize-500",
    segmentIndex: 1,
    sortOrder: 1,
    rewardType: "cash",
    label: { en: "₱ 500 Major Prize", fil: "₱ 500 Major Prize" },
    tierName: { en: "Gold Tier", fil: "Gold Tier" },
    amountPhp: 500,
    weight: 10,
    stockTotal: 4,
    stockRemaining: 3,
    color: "#3B82F6",
    isActive: true,
  },
  {
    id: "prize-300",
    segmentIndex: 2,
    sortOrder: 2,
    rewardType: "cash",
    label: { en: "₱ 300 Featured Prize", fil: "₱ 300 Featured Prize" },
    tierName: { en: "Emerald Tier", fil: "Emerald Tier" },
    amountPhp: 300,
    weight: 15,
    stockTotal: 8,
    stockRemaining: 7,
    color: "#10B981",
    isActive: true,
  },
  {
    id: "prize-item-1",
    segmentIndex: 3,
    sortOrder: 3,
    rewardType: "item",
    label: { en: "Wireless Earbuds", fil: "Wireless Earbuds" },
    tierName: { en: "Gift Item", fil: "Gift Item" },
    amountPhp: 0,
    weight: 15,
    stockTotal: 5,
    stockRemaining: 5,
    color: "#EC4899",
    isActive: true,
  },
  {
    id: "prize-150",
    segmentIndex: 4,
    sortOrder: 4,
    rewardType: "cash",
    label: { en: "₱ 150 Special Prize", fil: "₱ 150 Special Prize" },
    tierName: { en: "Amethyst Tier", fil: "Amethyst Tier" },
    amountPhp: 150,
    weight: 25,
    stockTotal: 20,
    stockRemaining: 20,
    color: "#8B5CF6",
    isActive: true,
  },
  {
    id: "prize-100",
    segmentIndex: 5,
    sortOrder: 5,
    rewardType: "cash",
    label: { en: "₱ 100 Standard Prize", fil: "₱ 100 Standard Prize" },
    tierName: { en: "Classic Tier", fil: "Classic Tier" },
    amountPhp: 100,
    weight: 20,
    stockTotal: null,
    stockRemaining: null,
    color: "#14B8A6",
    isActive: true,
  },
  {
    id: "prize-try-again",
    segmentIndex: 6,
    sortOrder: 6,
    rewardType: "try_again",
    label: { en: "Free Bonus Re-Spin", fil: "Libreng Ikot Muli" },
    tierName: { en: "Try Again", fil: "Subukan Muli" },
    amountPhp: 0,
    weight: 5,
    stockTotal: null,
    stockRemaining: null,
    color: "#F59E0B",
    isActive: true,
  },
  {
    id: "prize-no-prize",
    segmentIndex: 7,
    sortOrder: 7,
    rewardType: "no_prize",
    label: { en: "Better Luck Next Time", fil: "Bawi sa Susunod" },
    tierName: { en: "Consolation", fil: "Consolation" },
    amountPhp: 0,
    weight: 5,
    stockTotal: null,
    stockRemaining: null,
    color: "#64748B",
    isActive: true,
  },
];

let currentEventConfig: DynamicEventConfig = {
  id: "11111111-1111-4111-8111-111111111111",
  slug: "official-event-2026",
  status: "live",
  budgetCapPhp: 10000,
  content: {
    title: {
      en: "Welcome to the Prize Wheel",
      fil: "Welcome sa Prize Wheel",
    },
    subtitle: {
      en: "Complete your registration below to unlock your verified one-time spin.",
      fil: "Kumpletuhin ang iyong detalye sa ibaba para sa iyong verified one-time spin.",
    },
    wallTitle: {
      en: "Winners Board",
      fil: "Winners Board",
    },
    resultHeadline: {
      en: "Reward Unlocked",
      fil: "Nakuha Mo ang Premyo",
    },
  },
  settings: {
    showAmounts: true,
    soundsEnabled: true,
    showGuardianField: true,
  },
  themePreset: "studio-default",
  endsAtIso: "2026-12-31T23:59:59.000Z",
};

let currentPrizes: PrizeTierItem[] = DEFAULT_EVENT_PRIZES.map((p) => ({ ...p }));

const initialInvitesSeed: InviteRecord[] = [
  {
    id: "inv-1",
    codeDisplay: "VIP-2026",
    codeNormalized: normalizeInviteCode("VIP-2026"),
    codeHash: hashInviteCode("VIP-2026"),
    nicknameHint: "Open VIP Preview Link",
    status: "unused",
    expiresAtIso: "2026-12-31T23:59:59.000Z",
    usedAtIso: null,
    createdAtIso: "2026-11-29T01:00:00.000Z",
  },
  {
    id: "inv-2",
    codeDisplay: "K7QX-9M2P",
    codeNormalized: normalizeInviteCode("K7QX-9M2P"),
    codeHash: hashInviteCode("K7QX-9M2P"),
    nicknameHint: "Sofia Santos",
    status: "used",
    expiresAtIso: "2026-12-31T23:59:59.000Z",
    usedAtIso: "2026-11-29T04:45:00.000Z",
    createdAtIso: "2026-11-29T01:05:00.000Z",
  },
  {
    id: "inv-3",
    codeDisplay: "M4NP-8R3W",
    codeNormalized: normalizeInviteCode("M4NP-8R3W"),
    codeHash: hashInviteCode("M4NP-8R3W"),
    nicknameHint: "Lucas Mateo",
    status: "used",
    expiresAtIso: "2026-12-31T23:59:59.000Z",
    usedAtIso: "2026-11-29T04:12:00.000Z",
    createdAtIso: "2026-11-29T01:10:00.000Z",
  },
  {
    id: "inv-4",
    codeDisplay: "H9JK-5T6Y",
    codeNormalized: normalizeInviteCode("H9JK-5T6Y"),
    codeHash: hashInviteCode("H9JK-5T6Y"),
    nicknameHint: "Alex Rivera",
    status: "used",
    expiresAtIso: "2026-12-31T23:59:59.000Z",
    usedAtIso: "2026-11-29T03:50:00.000Z",
    createdAtIso: "2026-11-29T01:15:00.000Z",
  },
  {
    id: "inv-5",
    codeDisplay: "P3QR-7V4X",
    codeNormalized: normalizeInviteCode("P3QR-7V4X"),
    codeHash: hashInviteCode("P3QR-7V4X"),
    nicknameHint: "Bea Alonzo",
    status: "unused",
    expiresAtIso: "2026-12-25T15:59:59.000Z",
    usedAtIso: null,
    createdAtIso: "2026-11-29T02:00:00.000Z",
  },
  {
    id: "inv-6",
    codeDisplay: "E8XP-2D9K",
    codeNormalized: normalizeInviteCode("E8XP-2D9K"),
    codeHash: hashInviteCode("E8XP-2D9K"),
    nicknameHint: "Marco Reyes",
    status: "unused",
    expiresAtIso: "2025-12-31T23:59:59.000Z",
    usedAtIso: null,
    createdAtIso: "2026-11-28T02:00:00.000Z",
  },
  {
    id: "inv-7",
    codeDisplay: "R6VK-4W8N",
    codeNormalized: normalizeInviteCode("R6VK-4W8N"),
    codeHash: hashInviteCode("R6VK-4W8N"),
    nicknameHint: "Archived Guest Link",
    status: "revoked",
    expiresAtIso: "2026-12-31T23:59:59.000Z",
    usedAtIso: null,
    createdAtIso: "2026-11-28T03:00:00.000Z",
  },
];

let inviteRecords: InviteRecord[] = [...initialInvitesSeed];

let participantRecords: AdminParticipantRecord[] = [
  {
    spinId: "seed-1",
    participantId: "part-1",
    inviteCode: "K7QX-9M2P",
    displayName: "Sofia Santos",
    gcashNumberFull: "09178234519",
    gcashMasked: maskGcash("09178234519"),
    guardianName: "Elena Santos",
    prizeId: "prize-500",
    prizeLabel: { en: "₱ 500 Major Prize", fil: "₱ 500 Major Prize" },
    prizeTierName: { en: "Gold Tier", fil: "Gold Tier" },
    amountPhp: 500,
    prizeColor: "#3B82F6",
    segmentIndex: 1,
    landingJitter: 0.12,
    payoutStatus: "sent",
    payoutRef: "GC-904812731",
    paidAtIso: "2026-11-29T05:10:00.000Z",
    spunAtIso: "2026-11-29T04:45:00.000Z",
  },
  {
    spinId: "seed-2",
    participantId: "part-2",
    inviteCode: "M4NP-8R3W",
    displayName: "Lucas Mateo",
    gcashNumberFull: "09984120988",
    gcashMasked: maskGcash("09984120988"),
    guardianName: "",
    prizeId: "prize-300",
    prizeLabel: { en: "₱ 300 Featured Prize", fil: "₱ 300 Featured Prize" },
    prizeTierName: { en: "Emerald Tier", fil: "Emerald Tier" },
    amountPhp: 300,
    prizeColor: "#10B981",
    segmentIndex: 2,
    landingJitter: -0.08,
    payoutStatus: "pending",
    payoutRef: "",
    paidAtIso: null,
    spunAtIso: "2026-11-29T04:12:00.000Z",
  },
  {
    spinId: "seed-3",
    participantId: "part-3",
    inviteCode: "H9JK-5T6Y",
    displayName: "Alex Rivera",
    gcashNumberFull: "09153349021",
    gcashMasked: maskGcash("09153349021"),
    guardianName: "Maria Rivera",
    prizeId: "prize-200",
    prizeLabel: { en: "₱ 200 Bonus Prize", fil: "₱ 200 Bonus Prize" },
    prizeTierName: { en: "Sapphire Tier", fil: "Sapphire Tier" },
    amountPhp: 200,
    prizeColor: "#6366F1",
    segmentIndex: 3,
    landingJitter: 0.18,
    payoutStatus: "sent",
    payoutRef: "GC-904811209",
    paidAtIso: "2026-11-29T04:05:00.000Z",
    spunAtIso: "2026-11-29T03:50:00.000Z",
  },
];

let auditLogs: AuditLogEntry[] = [
  {
    id: "aud-3",
    action: "payout_marked_sent",
    summary: "Marked Sofia Santos (₱ 500) as sent • Ref GC-904812731",
    atIso: "2026-11-29T05:10:00.000Z",
  },
  {
    id: "aud-2",
    action: "guest_spin_completed",
    summary: "Sofia Santos completed spin → Gold Tier (₱ 500)",
    atIso: "2026-11-29T04:45:00.000Z",
  },
  {
    id: "aud-1",
    action: "event_published",
    summary: "Event 'official-event-2026' set to LIVE (Budget Cap ₱ 10,000)",
    atIso: "2026-11-29T01:00:00.000Z",
  },
];

let invitesOpenedCounter = 14;
let entriesSubmittedCounter = 8;

function appendAuditLog(action: string, summary: string): void {
  auditLogs = [
    {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      action,
      summary,
      atIso: new Date().toISOString(),
    },
    ...auditLogs,
  ].slice(0, 50);
}

export function getPublicEventState(): {
  event: DynamicEventConfig;
  prizes: PrizeTierItem[];
} {
  return {
    event: { ...currentEventConfig },
    prizes: currentPrizes.filter((p) => p.isActive).map((p, idx) => ({ ...p, segmentIndex: idx })),
  };
}

export function getServerWallEntries(): PublicWallEntry[] {
  const showAmounts = currentEventConfig.settings.showAmounts;
  return participantRecords
    .filter((item) => item.payoutStatus !== "void" && item.rewardType !== "no_prize")
    .map((item) => ({
      spinId: item.spinId,
      displayName: item.displayName,
      gcashMasked: item.gcashMasked,
      rewardType: item.rewardType ?? "cash",
      prizeLabel: item.prizeLabel,
      prizeTierName: item.prizeTierName,
      amountPhp: (item.rewardType ?? "cash") === "cash" && showAmounts ? item.amountPhp : null,
      prizeColor: item.prizeColor,
      spunAtIso: item.spunAtIso,
    }));
}

function extractBaseInviteNormalized(rawInviteCode: string): string {
  const baseSegment = rawInviteCode.split("-09")[0] ?? rawInviteCode;
  return normalizeInviteCode(baseSegment);
}

/**
 * Resolves the lifecycle state of an invite code on page load (`/s/[code]` or `/`):
 * - `"active"` (unused and within expiration window)
 * - `"already_used"` (idempotent replay with the recorded spin result)
 * - `"expired"` (`invites.expires_at` falling back to `events.ends_at` has passed)
 * - `"revoked"` (revoked by admin)
 * - `"not_found"` (code does not match any generated invite)
 */
export function resolveInviteAccess(rawCode: string, nowMs = Date.now()): InviteAccessState {
  const baseNormalized = extractBaseInviteNormalized(rawCode);
  const openPreviewNormalized = normalizeInviteCode("VIP-2026");

  if (!baseNormalized || baseNormalized === openPreviewNormalized) {
    return {
      state: "active",
      codeDisplay: "VIP-2026",
      nicknameHint: "",
      isOpenPreview: true,
      expiresAtIso: currentEventConfig.endsAtIso,
    };
  }

  const invite = inviteRecords.find((inv) => inv.codeNormalized === baseNormalized);
  if (!invite) {
    return {
      state: "not_found",
      codeDisplay: rawCode.trim().toUpperCase(),
    };
  }

  if (invite.status === "revoked") {
    return {
      state: "revoked",
      codeDisplay: invite.codeDisplay,
      nicknameHint: invite.nicknameHint,
    };
  }

  const maxUses = invite.maxUses === undefined ? 1 : invite.maxUses;
  const useCount = invite.useCount ?? (invite.status === "used" ? 1 : 0);
  const isMultiUse = maxUses === null || maxUses > 1;

  // For one-time invites, check if a completed spin already exists (idempotent replay)
  if (!isMultiUse) {
    const existingParticipant = participantRecords.find(
      (p) =>
        extractBaseInviteNormalized(p.inviteCode) === invite.codeNormalized &&
        (p.payoutStatus !== "void" || p.rewardType === "no_prize"),
    );
    if (invite.status === "used" && existingParticipant) {
      const rType: PrizeRewardType = existingParticipant.rewardType ?? "cash";
      return {
        state: "already_used",
        codeDisplay: invite.codeDisplay,
        nicknameHint: invite.nicknameHint,
        recordedSpin: {
          entry: {
            spinId: existingParticipant.spinId,
            displayName: existingParticipant.displayName,
            gcashMasked: existingParticipant.gcashMasked,
            rewardType: rType,
            prizeLabel: existingParticipant.prizeLabel,
            prizeTierName: existingParticipant.prizeTierName,
            amountPhp:
              rType === "cash" && currentEventConfig.settings.showAmounts
                ? existingParticipant.amountPhp
                : null,
            prizeColor: existingParticipant.prizeColor,
            spunAtIso: existingParticipant.spunAtIso,
          },
          prizeId: existingParticipant.prizeId,
          segmentIndex: existingParticipant.segmentIndex,
          landingJitter: existingParticipant.landingJitter,
          idempotentReplay: true,
        },
      };
    }
  } else if (invite.status === "used" || (maxUses !== null && useCount >= maxUses)) {
    return {
      state: "revoked",
      codeDisplay: invite.codeDisplay,
      nicknameHint: invite.nicknameHint,
    };
  }

  // Enforce invite expiration falling back to event ends_at (GEMINI.md §4 #7)
  const effectiveExpiryIso = invite.expiresAtIso ?? currentEventConfig.endsAtIso;
  if (effectiveExpiryIso && new Date(effectiveExpiryIso).getTime() <= nowMs) {
    return {
      state: "expired",
      codeDisplay: invite.codeDisplay,
      nicknameHint: invite.nicknameHint,
      expiresAtIso: effectiveExpiryIso,
    };
  }

  return {
    state: "active",
    codeDisplay: invite.codeDisplay,
    nicknameHint: invite.nicknameHint,
    isOpenPreview: false,
    isMultiUse,
    maxUses,
    useCount,
    expiresAtIso: effectiveExpiryIso,
  };
}

export function executeServerAuthoritativeSpin(params: {
  inviteCode: string;
  displayName: string;
  gcashNumber: string;
  guardianName?: string;
}):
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
  | { ok: false; error: string } {
  if (currentEventConfig.status !== "live") {
    return {
      ok: false,
      error: `This event is currently ${currentEventConfig.status.toUpperCase()}. Spins are paused.`,
    };
  }

  const baseCodeNormalized = extractBaseInviteNormalized(params.inviteCode);
  const isOpenPreview = baseCodeNormalized === normalizeInviteCode("VIP-2026");

  // If this is a dedicated invite link (not the open VIP-2026 preview), enforce invite lifecycle rules
  if (!isOpenPreview) {
    const access = resolveInviteAccess(params.inviteCode);
    if (access.state === "not_found") {
      return { ok: false, error: "Invite link not found." };
    }
    if (access.state === "revoked") {
      return { ok: false, error: "This invite link is no longer active." };
    }
    if (access.state === "already_used") {
      return {
        ok: true,
        data: access.recordedSpin,
      };
    }
    if (access.state === "expired") {
      return { ok: false, error: "This invite link has expired." };
    }
  }

  const matchedInviteRecord = inviteRecords.find(
    (inv) => inv.codeNormalized === baseCodeNormalized,
  );
  const matchedMaxUses =
    matchedInviteRecord?.maxUses === undefined ? 1 : matchedInviteRecord.maxUses;
  const isMultiUseInvite = matchedMaxUses === null || matchedMaxUses > 1;

  // Check if this specific one-time invite session already spun (idempotency rule)
  if (!isMultiUseInvite) {
    const existingByInvite = participantRecords.find(
      (p) =>
        (p.inviteCode === params.inviteCode ||
          (!isOpenPreview && extractBaseInviteNormalized(p.inviteCode) === baseCodeNormalized)) &&
        (p.payoutStatus !== "void" || p.rewardType === "no_prize"),
    );
    if (existingByInvite) {
      const rType: PrizeRewardType = existingByInvite.rewardType ?? "cash";
      return {
        ok: true,
        data: {
          entry: {
            spinId: existingByInvite.spinId,
            displayName: existingByInvite.displayName,
            gcashMasked: existingByInvite.gcashMasked,
            rewardType: rType,
            prizeLabel: existingByInvite.prizeLabel,
            prizeTierName: existingByInvite.prizeTierName,
            amountPhp:
              rType === "cash" && currentEventConfig.settings.showAmounts
                ? existingByInvite.amountPhp
                : null,
            prizeColor: existingByInvite.prizeColor,
            spunAtIso: existingByInvite.spunAtIso,
          },
          prizeId: existingByInvite.prizeId,
          segmentIndex: existingByInvite.segmentIndex,
          landingJitter: existingByInvite.landingJitter,
          idempotentReplay: true,
        },
      };
    }
  }

  // Enforce one spin per GCash number per event
  const duplicateGcash = participantRecords.find(
    (p) =>
      p.gcashNumberFull === params.gcashNumber &&
      (p.payoutStatus !== "void" || p.rewardType === "no_prize"),
  );
  if (duplicateGcash) {
    return {
      ok: false,
      error: "This GCash number has already completed a spin for this event.",
    };
  }

  const activePrizes = currentPrizes
    .filter((p) => p.isActive)
    .map((p, idx) => ({ ...p, segmentIndex: idx }));

  if (activePrizes.length < 2) {
    return { ok: false, error: "At least 2 active prizes are required on the wheel." };
  }

  const spentCashPhp = participantRecords
    .filter((p) => p.payoutStatus !== "void" && (p.rewardType ?? "cash") === "cash")
    .reduce((sum, p) => sum + p.amountPhp, 0);
  const remainingBudgetPhp =
    currentEventConfig.budgetCapPhp > 0
      ? Math.max(0, currentEventConfig.budgetCapPhp - spentCashPhp)
      : null;

  let pickedBase: WeightedPrizeCandidate;
  try {
    pickedBase = selectWeightedPrize(activePrizes, Math.random(), remainingBudgetPhp);
  } catch {
    return {
      ok: false,
      error:
        "All prizes for this event are currently out of stock or the budget cap has been reached.",
    };
  }

  const pickedPrize = activePrizes.find((p) => p.id === pickedBase.id) ?? activePrizes[0];
  if (!pickedPrize) {
    return { ok: false, error: "No prizes available in stock." };
  }

  const landingJitter = Number((Math.random() * 0.56 - 0.28).toFixed(3));
  const nowIso = new Date().toISOString();
  const spinId = `spin-${Date.now()}`;
  const masked = maskGcash(params.gcashNumber);
  const resolvedRewardType: PrizeRewardType = pickedPrize.rewardType ?? "cash";

  // If the wheel lands on a "try_again" segment, grant a Free Re-Spin without consuming the invite or GCash lock
  if (resolvedRewardType === "try_again") {
    appendAuditLog(
      "guest_spin_try_again",
      `${params.displayName} landed on '${pickedPrize.label.en}' → Free Re-Spin granted`,
    );
    return {
      ok: true,
      data: {
        entry: {
          spinId,
          displayName: params.displayName,
          gcashMasked: masked,
          rewardType: "try_again",
          prizeLabel: pickedPrize.label,
          prizeTierName: pickedPrize.tierName,
          amountPhp: null,
          prizeColor: pickedPrize.color,
          spunAtIso: nowIso,
        },
        prizeId: pickedPrize.id,
        segmentIndex: pickedPrize.segmentIndex,
        landingJitter,
        idempotentReplay: false,
      },
    };
  }

  // Decrement stock in store if finite
  currentPrizes = currentPrizes.map((p) => {
    if (p.id === pickedPrize.id && p.stockRemaining !== null && p.stockRemaining > 0) {
      return { ...p, stockRemaining: p.stockRemaining - 1 };
    }
    return p;
  });

  const newRecord: AdminParticipantRecord = {
    spinId,
    participantId: `part-${Date.now()}`,
    inviteCode: params.inviteCode,
    displayName: params.displayName,
    gcashNumberFull: params.gcashNumber,
    gcashMasked: masked,
    guardianName: params.guardianName ?? "",
    prizeId: pickedPrize.id,
    rewardType: resolvedRewardType,
    prizeLabel: pickedPrize.label,
    prizeTierName: pickedPrize.tierName,
    amountPhp: resolvedRewardType === "cash" ? pickedPrize.amountPhp : 0,
    prizeColor: pickedPrize.color,
    segmentIndex: pickedPrize.segmentIndex,
    landingJitter,
    payoutStatus: resolvedRewardType === "no_prize" ? "void" : "pending",
    payoutRef: resolvedRewardType === "item" ? `ITEM: ${pickedPrize.label.en}` : "",
    paidAtIso: null,
    spunAtIso: nowIso,
  };

  participantRecords = [newRecord, ...participantRecords];
  entriesSubmittedCounter += 1;

  // Increment invite use_count and mark used only when maxUses capacity is reached
  const cleanCode = normalizeInviteCode(params.inviteCode.split("-09")[0] ?? params.inviteCode);
  if (cleanCode !== normalizeInviteCode("VIP-2026")) {
    inviteRecords = inviteRecords.map((inv) => {
      if (inv.codeNormalized !== cleanCode) return inv;
      const maxU = inv.maxUses === undefined ? 1 : inv.maxUses;
      const nextCount = (inv.useCount ?? 0) + 1;
      const reachedCap = maxU !== null && nextCount >= maxU;
      return {
        ...inv,
        useCount: nextCount,
        usedAtIso: nowIso,
        status: reachedCap ? "used" : inv.status,
      };
    });
  }

  appendAuditLog(
    "guest_spin_completed",
    resolvedRewardType === "item"
      ? `${params.displayName} spun → ${pickedPrize.tierName.en} (${pickedPrize.label.en})`
      : resolvedRewardType === "no_prize"
        ? `${params.displayName} spun → ${pickedPrize.label.en}`
        : `${params.displayName} spun → ${pickedPrize.tierName.en} (${formatPesos(pickedPrize.amountPhp)})`,
  );

  return {
    ok: true,
    data: {
      entry: {
        spinId,
        displayName: params.displayName,
        gcashMasked: masked,
        rewardType: resolvedRewardType,
        prizeLabel: pickedPrize.label,
        prizeTierName: pickedPrize.tierName,
        amountPhp:
          resolvedRewardType === "cash" && currentEventConfig.settings.showAmounts
            ? pickedPrize.amountPhp
            : null,
        prizeColor: pickedPrize.color,
        spunAtIso: nowIso,
      },
      prizeId: pickedPrize.id,
      segmentIndex: pickedPrize.segmentIndex,
      landingJitter,
      idempotentReplay: false,
    },
  };
}

// ============================================================================
// Admin Dashboard Store Operations (Audited)
// ============================================================================

export function getAdminDashboardSnapshot(): {
  event: DynamicEventConfig;
  events: EventHistoryItem[];
  prizes: PrizeTierItem[];
  invites: InviteRecord[];
  participants: AdminParticipantRecord[];
  auditLogs: AuditLogEntry[];
  analytics: AnalyticsSummary;
} {
  const validParticipants = participantRecords.filter((p) => p.payoutStatus !== "void");
  const totalAwardedPhp = validParticipants.reduce((sum, p) => sum + p.amountPhp, 0);
  const totalSentPhp = validParticipants
    .filter((p) => p.payoutStatus === "sent")
    .reduce((sum, p) => sum + p.amountPhp, 0);
  const totalPendingPhp = validParticipants
    .filter((p) => p.payoutStatus === "pending")
    .reduce((sum, p) => sum + p.amountPhp, 0);

  const remainingStockFinite = currentPrizes
    .filter((p) => p.isActive && p.stockRemaining !== null)
    .reduce((sum, p) => sum + (p.stockRemaining ?? 0), 0);

  const prizeDistribution = currentPrizes.map((p) => ({
    prizeId: p.id,
    rewardType: p.rewardType ?? "cash",
    label: p.tierName.en,
    color: p.color,
    amountPhp: p.amountPhp,
    winCount: validParticipants.filter((part) => part.prizeId === p.id).length,
    stockRemaining: p.stockRemaining,
  }));

  const payoutCounts = {
    pending: participantRecords.filter((p) => p.payoutStatus === "pending").length,
    sent: participantRecords.filter((p) => p.payoutStatus === "sent").length,
    failed: participantRecords.filter((p) => p.payoutStatus === "failed").length,
    void: participantRecords.filter((p) => p.payoutStatus === "void").length,
  };

  const analytics: AnalyticsSummary = {
    funnel: {
      invitesCreated: Math.max(inviteRecords.length, validParticipants.length + 2),
      invitesOpened: Math.max(invitesOpenedCounter, validParticipants.length + 4),
      entriesSubmitted: Math.max(entriesSubmittedCounter, validParticipants.length + 1),
      spinsCompleted: validParticipants.length,
    },
    budget: {
      budgetCapPhp: currentEventConfig.budgetCapPhp,
      totalAwardedPhp,
      totalSentPhp,
      totalPendingPhp,
      remainingStockFinite,
    },
    prizeDistribution,
    payoutCounts,
    deviceTierMetrics: [
      { tier: "high", sessions: 11, avgLoadMs: 840 },
      { tier: "medium", sessions: 16, avgLoadMs: 1180 },
      { tier: "low", sessions: 6, avgLoadMs: 1540 },
      { tier: "reduced", sessions: 2, avgLoadMs: 620 },
    ],
  };

  return {
    event: { ...currentEventConfig },
    events: [
      {
        id: currentEventConfig.id,
        slug: currentEventConfig.slug,
        titleEn: currentEventConfig.content.title.en || "Untitled Event",
        status: currentEventConfig.status,
        budgetCapPhp: currentEventConfig.budgetCapPhp,
        totalAwardedPhp,
        spinsCount: validParticipants.length,
        invitesCount: inviteRecords.length,
        prizesCount: currentPrizes.filter((p) => p.isActive).length,
        createdAtIso: "2026-11-29T00:00:00.000Z",
        endsAtIso: currentEventConfig.endsAtIso,
      },
    ],
    prizes: currentPrizes.map((p, idx) => ({ ...p, segmentIndex: idx })),
    invites: [...inviteRecords],
    participants: [...participantRecords],
    auditLogs: [...auditLogs],
    analytics,
  };
}

export function updateAdminEventConfig(next: Partial<DynamicEventConfig>): DynamicEventConfig {
  currentEventConfig = {
    ...currentEventConfig,
    ...next,
    themePreset:
      next.themePreset !== undefined
        ? normalizeBuiltInSceneryId(next.themePreset)
        : currentEventConfig.themePreset,
    content: next.content
      ? { ...currentEventConfig.content, ...next.content }
      : currentEventConfig.content,
    settings: next.settings
      ? { ...currentEventConfig.settings, ...next.settings }
      : currentEventConfig.settings,
  };
  appendAuditLog(
    "event_config_updated",
    `Updated event '${currentEventConfig.content.title.en}' (Status: ${currentEventConfig.status.toUpperCase()}, Scenery: ${currentEventConfig.themePreset}, Budget Cap: ${formatPesos(currentEventConfig.budgetCapPhp)})`,
  );
  return { ...currentEventConfig };
}

export function saveAdminPrizePool(nextPrizes: PrizeTierItem[]): PrizeTierItem[] {
  currentPrizes = nextPrizes.map((p, idx) => ({
    ...p,
    wheelSlots: clampWheelSlots(p.wheelSlots ?? 1),
    segmentIndex: idx,
    sortOrder: idx,
  }));
  appendAuditLog(
    "prize_pool_updated",
    `Updated prize pool (${currentPrizes.filter((p) => p.isActive).length} active wheel segments)`,
  );
  return currentPrizes.map((p) => ({ ...p }));
}

export function createAdminInvite(params: {
  nicknameHint: string;
  expiresAtIso: string | null;
  customCode?: string;
  maxUses?: number | null;
}): InviteRecord {
  const rawCode = params.customCode?.trim()
    ? formatInviteCode(params.customCode)
    : generateInviteCode(8);
  const normalized = normalizeInviteCode(rawCode);
  const normalizedMaxUses =
    params.maxUses === null
      ? null
      : typeof params.maxUses === "number" && Number.isFinite(params.maxUses) && params.maxUses >= 1
        ? Math.floor(params.maxUses)
        : 1;

  const record: InviteRecord = {
    id: `inv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    codeDisplay: rawCode,
    codeNormalized: normalized,
    codeHash: hashInviteCode(rawCode),
    nicknameHint: params.nicknameHint.trim() || "Guest Invitee",
    status: "unused",
    maxUses: normalizedMaxUses,
    useCount: 0,
    expiresAtIso: params.expiresAtIso,
    firstOpenedAtIso: null,
    usedAtIso: null,
    createdAtIso: new Date().toISOString(),
  };

  inviteRecords = [record, ...inviteRecords];
  invitesOpenedCounter += 1;
  appendAuditLog(
    "invite_generated",
    `Generated ${normalizedMaxUses === 1 ? "one-time" : normalizedMaxUses === null ? "unlimited shared" : `${normalizedMaxUses}-use shared`} invite ${record.codeDisplay} for '${record.nicknameHint}'`,
  );
  return record;
}

export function createAdminInvitesBulk(params: {
  recipients: readonly string[];
  expiresAtIso: string | null;
}): InviteRecord[] {
  const created: InviteRecord[] = [];
  for (const rawName of params.recipients) {
    const cleanName = rawName.trim();
    if (!cleanName) continue;
    const rawCode = generateInviteCode(10);
    const normalized = normalizeInviteCode(rawCode);
    const record: InviteRecord = {
      id: `inv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      codeDisplay: rawCode,
      codeNormalized: normalized,
      codeHash: hashInviteCode(rawCode),
      nicknameHint: cleanName,
      status: "unused",
      expiresAtIso: params.expiresAtIso,
      firstOpenedAtIso: null,
      usedAtIso: null,
      createdAtIso: new Date().toISOString(),
    };
    inviteRecords = [record, ...inviteRecords];
    created.push(record);
  }
  if (created.length > 0) {
    appendAuditLog("invite_bulk_generated", `Generated ${created.length} one-time invites in bulk`);
  }
  return created;
}

export function regenerateAdminInvite(inviteId: string): InviteRecord | null {
  let regenerated: InviteRecord | null = null;
  inviteRecords = inviteRecords.map((inv) => {
    if (inv.id !== inviteId || inv.status === "used") {
      return inv;
    }
    const rawCode = generateInviteCode(10);
    regenerated = {
      ...inv,
      codeDisplay: rawCode,
      codeNormalized: normalizeInviteCode(rawCode),
      codeHash: hashInviteCode(rawCode),
      status: "unused",
      firstOpenedAtIso: null,
    };
    return regenerated;
  });

  if (regenerated) {
    const rec = regenerated as InviteRecord;
    appendAuditLog(
      "invite_regenerated",
      `Regenerated invite link for '${rec.nicknameHint}' (${rec.codeDisplay})`,
    );
  }
  return regenerated;
}

export function deleteAdminInvite(inviteId: string): boolean {
  const target = inviteRecords.find((inv) => inv.id === inviteId);
  if (!target || target.status === "used") {
    return false;
  }
  inviteRecords = inviteRecords.filter((inv) => inv.id !== inviteId);
  appendAuditLog(
    "invite_deleted",
    `Deleted unused invite ${target.codeDisplay} (${target.nicknameHint})`,
  );
  return true;
}

export function updateAdminInviteStatus(params: {
  inviteId: string;
  action: "revoke" | "restore" | "extend7d";
}): InviteRecord | null {
  let updated: InviteRecord | null = null;
  inviteRecords = inviteRecords.map((inv) => {
    if (inv.id !== params.inviteId) {
      return inv;
    }
    if (params.action === "revoke") {
      updated = { ...inv, status: "revoked" };
    } else if (params.action === "restore") {
      updated = { ...inv, status: "unused" };
    } else if (params.action === "extend7d") {
      const baseMs = inv.expiresAtIso ? new Date(inv.expiresAtIso).getTime() : Date.now();
      const extendedIso = new Date(
        Math.max(Date.now(), baseMs) + 7 * 24 * 60 * 60 * 1000,
      ).toISOString();
      updated = {
        ...inv,
        expiresAtIso: extendedIso,
        status: inv.status === "revoked" ? "unused" : inv.status,
      };
    }
    return updated ?? inv;
  });

  if (updated) {
    const rec = updated as InviteRecord;
    appendAuditLog(
      `invite_${params.action}`,
      `Invite ${rec.codeDisplay} (${rec.nicknameHint}) → ${params.action.toUpperCase()}`,
    );
  }
  return updated;
}

export function updateAdminParticipantPayout(params: {
  spinId: string;
  payoutStatus: PayoutStatus;
  payoutRef?: string;
}): AdminParticipantRecord | null {
  let updated: AdminParticipantRecord | null = null;
  let previousStatus: PayoutStatus | null = null;
  let prizeIdToAdjust: string | null = null;

  participantRecords = participantRecords.map((part) => {
    if (part.spinId !== params.spinId) {
      return part;
    }
    previousStatus = part.payoutStatus;
    prizeIdToAdjust = part.prizeId;
    updated = {
      ...part,
      payoutStatus: params.payoutStatus,
      payoutRef: params.payoutRef !== undefined ? params.payoutRef.trim() : part.payoutRef,
      paidAtIso: params.payoutStatus === "sent" ? new Date().toISOString() : part.paidAtIso,
    };
    return updated;
  });

  if (updated && prizeIdToAdjust && previousStatus !== null) {
    const transitioningToVoid = previousStatus !== "void" && params.payoutStatus === "void";
    const transitioningFromVoid = previousStatus === "void" && params.payoutStatus !== "void";
    if (transitioningToVoid || transitioningFromVoid) {
      const delta = transitioningToVoid ? 1 : -1;
      currentPrizes = currentPrizes.map((p) => {
        if (p.id !== prizeIdToAdjust || p.stockRemaining === null) {
          return p;
        }
        const nextRemaining = Math.max(
          0,
          p.stockTotal !== null
            ? Math.min(p.stockTotal, p.stockRemaining + delta)
            : p.stockRemaining + delta,
        );
        return { ...p, stockRemaining: nextRemaining };
      });
    }

    const rec = updated as AdminParticipantRecord;
    appendAuditLog(
      `payout_${params.payoutStatus}`,
      `Marked ${rec.displayName} (${formatPesos(rec.amountPhp)}) as ${params.payoutStatus.toUpperCase()}${rec.payoutRef ? ` • Ref ${rec.payoutRef}` : ""}`,
    );
  }
  return updated;
}

export function editAdminParticipantDetails(params: {
  spinId: string;
  displayName: string;
  gcashNumberFull: string;
}): AdminParticipantRecord | null {
  const normalizedGcash = normalizeGcash(params.gcashNumberFull);
  let updated: AdminParticipantRecord | null = null;

  participantRecords = participantRecords.map((part) => {
    if (part.spinId !== params.spinId) {
      return part;
    }
    updated = {
      ...part,
      displayName: params.displayName.trim(),
      gcashNumberFull: normalizedGcash,
      gcashMasked: maskGcash(normalizedGcash),
    };
    return updated;
  });

  if (updated) {
    const rec = updated as AdminParticipantRecord;
    appendAuditLog(
      "participant_edited",
      `Edited participant ${rec.displayName} (${rec.gcashMasked})`,
    );
  }
  return updated;
}

let activeAdminPasscode = process.env.ADMIN_PASSCODE?.trim() || "2026";

export function getServerAdminPasscode(): string {
  return activeAdminPasscode;
}

export function updateServerAdminPasscode(nextPasscode: string): void {
  activeAdminPasscode = nextPasscode.trim();
  appendAuditLog("security_passcode_rotated", "Organizer rotated the Admin Studio access passcode");
}
