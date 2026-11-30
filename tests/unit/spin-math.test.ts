import {
  type WeightedPrizeCandidate,
  computeDeterministicLanding,
  resolveSegmentFromRotationDeg,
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
});
