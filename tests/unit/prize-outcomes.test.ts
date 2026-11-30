import {
  type PrizeTierItem,
  createAdminInvite,
  executeServerAuthoritativeSpin,
  getAdminDashboardSnapshot,
  getPublicEventState,
  getServerWallEntries,
  resolveInviteAccess,
  saveAdminPrizePool,
} from "@/features/spin/server-store";
import { normalizePrizePercentages } from "@/lib/spin-math";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

function buildTestPool(prizes: PrizeTierItem[]): PrizeTierItem[] {
  return prizes.map((p, idx) => ({ ...p, segmentIndex: idx, sortOrder: idx }));
}

function makeWedge(overrides: Partial<PrizeTierItem> & Pick<PrizeTierItem, "id">): PrizeTierItem {
  return {
    id: overrides.id,
    rewardType: overrides.rewardType ?? "cash",
    label: overrides.label ?? { en: "₱500 Cash", fil: "₱500 Cash" },
    tierName: overrides.tierName ?? { en: "Gold Tier", fil: "Gold Tier" },
    amountPhp: overrides.amountPhp ?? 500,
    weight: overrides.weight ?? 50,
    stockTotal: overrides.stockTotal === undefined ? 5 : overrides.stockTotal,
    stockRemaining: overrides.stockRemaining === undefined ? 5 : overrides.stockRemaining,
    color: overrides.color ?? "#3B82F6",
    isActive: overrides.isActive ?? true,
    segmentIndex: overrides.segmentIndex ?? 0,
    sortOrder: overrides.sortOrder ?? 0,
  };
}

describe("normalizePrizePercentages", () => {
  it("returns an empty array for empty input", () => {
    expect(normalizePrizePercentages([])).toEqual([]);
  });

  it("distributes unequal weights proportionally to sum cleanly to 100.0%", () => {
    const result = normalizePrizePercentages([1, 1, 1]);
    const total = Number(result.reduce((acc, v) => acc + v, 0).toFixed(1));
    expect(total).toBe(100);
    for (const value of result) {
      expect(value).toBeGreaterThanOrEqual(33.3);
      expect(value).toBeLessThanOrEqual(33.4);
    }
  });

  it("splits equally to 100.0% when all weights are zero", () => {
    const result = normalizePrizePercentages([0, 0, 0, 0]);
    expect(result).toEqual([25, 25, 25, 25]);
  });

  it("preserves explicit zero-weight segments when other segments have positive weights", () => {
    const result = normalizePrizePercentages([10, 0, 30]);
    expect(result[1]).toBe(0);
    expect(result[0]).toBe(25);
    expect(result[2]).toBe(75);
  });
});

describe("Expanded wheel outcome types (item, try_again, no_prize)", () => {
  let originalPrizes: PrizeTierItem[] = [];

  beforeEach(() => {
    originalPrizes = getAdminDashboardSnapshot().prizes;
  });

  afterEach(() => {
    saveAdminPrizePool(originalPrizes);
  });

  it("awards physical 'item' prizes with null public Peso amount and tracks them on the wall", () => {
    saveAdminPrizePool(
      buildTestPool([
        makeWedge({
          id: "item-earbuds",
          rewardType: "item",
          label: { en: "Wireless Earbuds", fil: "Wireless Earbuds" },
          tierName: { en: "Gadget Gift", fil: "Regalong Gadget" },
          amountPhp: 0,
          weight: 100,
          stockTotal: 2,
          stockRemaining: 2,
        }),
        makeWedge({
          id: "cash-fallback",
          rewardType: "cash",
          amountPhp: 100,
          weight: 0,
        }),
      ]),
    );

    const invite = createAdminInvite({ nicknameHint: "Item Tester", expiresAtIso: null });
    const spinRes = executeServerAuthoritativeSpin({
      inviteCode: invite.codeDisplay,
      displayName: "Marco Santos",
      gcashNumber: "09171112233",
    });

    expect(spinRes.ok).toBe(true);
    if (!spinRes.ok) return;

    expect(spinRes.data.entry.rewardType).toBe("item");
    expect(spinRes.data.entry.amountPhp).toBeNull();
    expect(spinRes.data.entry.prizeLabel.en).toBe("Wireless Earbuds");

    const postInvite = resolveInviteAccess(invite.codeDisplay);
    expect(postInvite.state).toBe("already_used");

    const updatedItemWedge = getPublicEventState().prizes.find((p) => p.id === "item-earbuds");
    expect(updatedItemWedge?.stockRemaining).toBe(1);

    const wallMatch = getServerWallEntries().find((w) => w.spinId === spinRes.data.entry.spinId);
    expect(wallMatch?.rewardType).toBe("item");
    expect(wallMatch?.amountPhp).toBeNull();
    expect("gcashNumberFull" in (wallMatch ?? {})).toBe(false);
  });

  it("grants a free bonus re-spin for 'try_again' without consuming the invite or GCash lock", () => {
    saveAdminPrizePool(
      buildTestPool([
        makeWedge({
          id: "try-again-wedge",
          rewardType: "try_again",
          label: { en: "Spin Again!", fil: "Umikot Ulit!" },
          tierName: { en: "Bonus Spin", fil: "Bonus Spin" },
          amountPhp: 0,
          weight: 100,
          stockTotal: null,
          stockRemaining: null,
        }),
        makeWedge({
          id: "cash-win",
          rewardType: "cash",
          amountPhp: 200,
          weight: 0,
        }),
      ]),
    );

    const invite = createAdminInvite({ nicknameHint: "Retry Tester", expiresAtIso: null });
    const firstSpin = executeServerAuthoritativeSpin({
      inviteCode: invite.codeDisplay,
      displayName: "Bea Alonzo",
      gcashNumber: "09172223344",
    });

    expect(firstSpin.ok).toBe(true);
    if (!firstSpin.ok) return;
    expect(firstSpin.data.entry.rewardType).toBe("try_again");
    expect(firstSpin.data.entry.amountPhp).toBeNull();

    // Invite remains unused and guest is NOT added to the Winners Board yet
    expect(resolveInviteAccess(invite.codeDisplay).state).toBe("active");
    expect(getServerWallEntries().some((w) => w.spinId === firstSpin.data.entry.spinId)).toBe(
      false,
    );

    // Swap weights so the bonus re-spin lands on the cash wedge with the exact same invite & GCash
    saveAdminPrizePool(
      buildTestPool([
        makeWedge({
          id: "try-again-wedge",
          rewardType: "try_again",
          label: { en: "Spin Again!", fil: "Umikot Ulit!" },
          tierName: { en: "Bonus Spin", fil: "Bonus Spin" },
          amountPhp: 0,
          weight: 0,
          stockTotal: null,
          stockRemaining: null,
        }),
        makeWedge({
          id: "cash-win",
          rewardType: "cash",
          amountPhp: 200,
          weight: 100,
        }),
      ]),
    );

    const secondSpin = executeServerAuthoritativeSpin({
      inviteCode: invite.codeDisplay,
      displayName: "Bea Alonzo",
      gcashNumber: "09172223344",
    });

    expect(secondSpin.ok).toBe(true);
    if (!secondSpin.ok) return;
    expect(secondSpin.data.entry.rewardType).toBe("cash");
    expect(secondSpin.data.entry.amountPhp).toBe(200);
    expect(resolveInviteAccess(invite.codeDisplay).state).toBe("already_used");
  });

  it("records 'no_prize' as void payout, excludes it from public wall, and replays idempotently", () => {
    saveAdminPrizePool(
      buildTestPool([
        makeWedge({
          id: "no-prize-wedge",
          rewardType: "no_prize",
          label: { en: "Better Luck Next Time", fil: "Bawi sa Susunod" },
          tierName: { en: "Holiday Cheer", fil: "Maligayang Pasko" },
          amountPhp: 0,
          weight: 100,
          stockTotal: null,
          stockRemaining: null,
        }),
        makeWedge({
          id: "cash-other",
          rewardType: "cash",
          amountPhp: 150,
          weight: 0,
        }),
      ]),
    );

    const invite = createAdminInvite({ nicknameHint: "Consolation Tester", expiresAtIso: null });
    const spinRes = executeServerAuthoritativeSpin({
      inviteCode: invite.codeDisplay,
      displayName: "Carlos Reyes",
      gcashNumber: "09173334455",
    });

    expect(spinRes.ok).toBe(true);
    if (!spinRes.ok) return;

    expect(spinRes.data.entry.rewardType).toBe("no_prize");
    expect(spinRes.data.entry.amountPhp).toBeNull();

    // Consumed invite prevents further spins and replays idempotently
    const inviteState = resolveInviteAccess(invite.codeDisplay);
    expect(inviteState.state).toBe("already_used");
    if (inviteState.state === "already_used") {
      expect(inviteState.recordedSpin.entry.rewardType).toBe("no_prize");
      expect(inviteState.recordedSpin.idempotentReplay).toBe(true);
    }

    const replaySpin = executeServerAuthoritativeSpin({
      inviteCode: invite.codeDisplay,
      displayName: "Carlos Reyes",
      gcashNumber: "09173334455",
    });
    expect(replaySpin.ok).toBe(true);
    if (replaySpin.ok) {
      expect(replaySpin.data.idempotentReplay).toBe(true);
      expect(replaySpin.data.entry.spinId).toBe(spinRes.data.entry.spinId);
    }

    // Excluded from public Winners Board, but recorded with payoutStatus = void in Admin snapshot
    expect(getServerWallEntries().some((w) => w.spinId === spinRes.data.entry.spinId)).toBe(false);
    const adminRow = getAdminDashboardSnapshot().participants.find(
      (p) => p.spinId === spinRes.data.entry.spinId,
    );
    expect(adminRow?.rewardType).toBe("no_prize");
    expect(adminRow?.payoutStatus).toBe("void");
    expect(adminRow?.amountPhp).toBe(0);
  });
});
