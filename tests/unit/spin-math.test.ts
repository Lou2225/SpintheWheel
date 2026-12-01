import {
  type WeightedPrizeCandidate,
  computeDeterministicLanding,
  expandPrizesToWheelSlots,
  resolveSegmentFromRotationDeg,
  resolveVisualSlotIndexForPrize,
  selectWeightedPrize,
} from "@/lib/spin-math";
import { describe, expect, it } from "vitest";

describe("Spin Math & Stock Selection (src/lib/spin-math.ts)", () => {
  describe("computeDeterministicLanding", () => {
    it("lands on the exact server-provided segmentIndex for every segment and jitter value", () => {
      const segmentCounts = [4, 6, 8, 12];
      const jitters = [-0.35, -0.2, 0, 0.15, 0.35];

      for (const segmentCount of segmentCounts) {
        for (let segmentIndex = 0; segmentIndex < segmentCount; segmentIndex++) {
          for (const landingJitter of jitters) {
            const result = computeDeterministicLanding({
              segmentIndex,
              segmentCount,
              landingJitter,
              fullTurns: 7,
            });
            expect(result.resolvedSegmentIndex).toBe(segmentIndex);
            expect(resolveSegmentFromRotationDeg(result.finalRotationDeg, segmentCount)).toBe(
              segmentIndex,
            );
          }
        }
      }
    });

    it("clamps extreme jitter so it can never cross into a neighboring segment", () => {
      const resultHigh = computeDeterministicLanding({
        segmentIndex: 2,
        segmentCount: 8,
        landingJitter: 0.99,
      });
      const resultLow = computeDeterministicLanding({
        segmentIndex: 2,
        segmentCount: 8,
        landingJitter: -0.99,
      });
      expect(resultHigh.resolvedSegmentIndex).toBe(2);
      expect(resultLow.resolvedSegmentIndex).toBe(2);
    });
  });

  describe("selectWeightedPrize", () => {
    const samplePool: WeightedPrizeCandidate[] = [
      { id: "jackpot-1000", segmentIndex: 0, weight: 5, stockRemaining: 0, isActive: true },
      { id: "gold-500", segmentIndex: 1, weight: 15, stockRemaining: 2, isActive: true },
      { id: "silver-200", segmentIndex: 2, weight: 85, stockRemaining: null, isActive: true },
      { id: "inactive-prize", segmentIndex: 3, weight: 50, stockRemaining: 10, isActive: false },
    ];

    it("never selects an out-of-stock (stockRemaining = 0) or inactive prize", () => {
      for (let i = 0; i < 100; i++) {
        const picked = selectWeightedPrize(samplePool, i / 100);
        expect(picked.id).not.toBe("jackpot-1000");
        expect(picked.id).not.toBe("inactive-prize");
      }
    });

    it("respects relative weights among eligible prizes", () => {
      // Eligible total weight = 15 (gold-500) + 85 (silver-200) = 100
      expect(selectWeightedPrize(samplePool, 0.0).id).toBe("gold-500");
      expect(selectWeightedPrize(samplePool, 0.14).id).toBe("gold-500");
      expect(selectWeightedPrize(samplePool, 0.15).id).toBe("silver-200");
      expect(selectWeightedPrize(samplePool, 0.99).id).toBe("silver-200");
    });

    it("throws NO_PRIZES_IN_STOCK when all active prizes have 0 stock remaining", () => {
      const exhaustedPool: WeightedPrizeCandidate[] = [
        { id: "p1", segmentIndex: 0, weight: 10, stockRemaining: 0, isActive: true },
      ];
      expect(() => selectWeightedPrize(exhaustedPool, 0.5)).toThrow("NO_PRIZES_IN_STOCK");
    });
  });

  describe("expandPrizesToWheelSlots (opposite-side spacing)", () => {
    it("places 2 copies of the same prize on exact opposite sides (180° apart)", () => {
      const prizes = [
        { id: "p-20", wheelSlots: 2 },
        { id: "p-50", wheelSlots: 1 },
        { id: "p-100", wheelSlots: 1 },
        { id: "p-200", wheelSlots: 1 },
        { id: "p-500", wheelSlots: 1 },
      ];
      const slots = expandPrizesToWheelSlots(prizes);
      expect(slots).toHaveLength(6);

      const p20Positions = slots.filter((s) => s.prize.id === "p-20").map((s) => s.slotIndex);
      expect(p20Positions).toEqual([0, 3]);
    });

    it("interleaves multiple 2-copy prizes symmetrically without adjacent duplicates", () => {
      const prizes = [
        { id: "p-20", wheelSlots: 2 },
        { id: "p-50", wheelSlots: 2 },
        { id: "p-100", wheelSlots: 1 },
        { id: "p-200", wheelSlots: 1 },
        { id: "p-500", wheelSlots: 1 },
        { id: "p-1000", wheelSlots: 1 },
      ];
      const slots = expandPrizesToWheelSlots(prizes);
      expect(slots).toHaveLength(8);

      const p20 = slots.filter((s) => s.prize.id === "p-20").map((s) => s.slotIndex);
      const p50 = slots.filter((s) => s.prize.id === "p-50").map((s) => s.slotIndex);
      expect(p20).toEqual([0, 4]);
      expect(p50).toEqual([2, 6]);
    });

    it("deterministically maps a winning prize index to one of its visual slots and lands accurately", () => {
      const prizes = [
        { id: "p-20", wheelSlots: 2 },
        { id: "p-50", wheelSlots: 1 },
        { id: "p-100", wheelSlots: 1 },
        { id: "p-500", wheelSlots: 1 },
      ];
      const slots = expandPrizesToWheelSlots(prizes);
      const visualIdxA = resolveVisualSlotIndexForPrize(slots, 0, 0.12);
      const visualIdxB = resolveVisualSlotIndexForPrize(slots, 0, 0.12);
      expect(visualIdxA).toBe(visualIdxB);
      expect(slots[visualIdxA]?.prize.id).toBe("p-20");

      const landing = computeDeterministicLanding({
        segmentIndex: visualIdxA,
        segmentCount: slots.length,
        landingJitter: 0.12,
      });
      expect(slots[landing.resolvedSegmentIndex]?.prize.id).toBe("p-20");
    });

    it("prefers winningPrizeId over stale segmentIndex when prizes are reordered", () => {
      const reorderedPrizes = [
        { id: "p-500", wheelSlots: 1 },
        { id: "p-20", wheelSlots: 2 },
        { id: "p-100", wheelSlots: 1 },
      ];
      const slots = expandPrizesToWheelSlots(reorderedPrizes);
      // Old segmentIndex was 0 (p-20 before reorder), now index 0 is p-500
      const resolvedSlot = resolveVisualSlotIndexForPrize(slots, 0, 0.15, "p-20");
      expect(slots[resolvedSlot]?.prize.id).toBe("p-20");
    });
  });

  describe("selectWeightedPrize budget cap enforcement", () => {
    it("excludes cash prizes that exceed remainingBudgetPhp while keeping fitting cash and non-cash prizes", () => {
      const prizes = [
        {
          id: "p-1000",
          segmentIndex: 0,
          weight: 50,
          stockRemaining: 1,
          isActive: true,
          amountPhp: 1000,
          rewardType: "cash" as const,
        },
        {
          id: "p-100",
          segmentIndex: 1,
          weight: 25,
          stockRemaining: 5,
          isActive: true,
          amountPhp: 100,
          rewardType: "cash" as const,
        },
        {
          id: "p-try",
          segmentIndex: 2,
          weight: 25,
          stockRemaining: null,
          isActive: true,
          amountPhp: 0,
          rewardType: "try_again" as const,
        },
      ];

      // With ₱420 remaining budget, ₱1,000 must never be picked even at randomUnit = 0
      const pickLow = selectWeightedPrize(prizes, 0, 420);
      expect(pickLow.id).toBe("p-100");

      const pickHigh = selectWeightedPrize(prizes, 0.99, 420);
      expect(pickHigh.id).toBe("p-try");
    });

    it("throws NO_PRIZES_IN_STOCK when remaining budget is 0 and only cash prizes exist", () => {
      const cashOnly = [
        {
          id: "p-100",
          segmentIndex: 0,
          weight: 100,
          stockRemaining: 5,
          isActive: true,
          amountPhp: 100,
          rewardType: "cash" as const,
        },
      ];
      expect(() => selectWeightedPrize(cashOnly, 0.5, 0)).toThrow("NO_PRIZES_IN_STOCK");
    });
  });
});
