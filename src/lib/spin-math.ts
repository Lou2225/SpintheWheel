/**
 * Deterministic wheel landing math and weighted prize selection math.
 * Used by unit tests and the 3D SpinDirector (`docs/MOTION.md` §3 Scene 4).
 */

export interface WheelLandingParams {
  segmentIndex: number;
  segmentCount: number;
  /** Server-provided jitter within [-0.35, 0.35] so the pointer never lands on a border line */
  landingJitter: number;
  /** Number of full 360° revolutions before settling (default 6..8) */
  fullTurns?: number;
}

export interface WheelLandingResult {
  segmentAngleDeg: number;
  targetCenterDeg: number;
  jitterDeg: number;
  finalRotationDeg: number;
  finalRotationRad: number;
  resolvedSegmentIndex: number;
}

const MAX_SAFE_JITTER = 0.35;

/**
 * Clamps landingJitter to `[-0.35, 0.35]` and computes the exact final rotation
 * (in degrees and radians) so the top pointer lands inside `segmentIndex`.
 */
export function computeDeterministicLanding(params: WheelLandingParams): WheelLandingResult {
  const { segmentIndex, segmentCount, landingJitter, fullTurns = 7 } = params;

  if (!Number.isInteger(segmentCount) || segmentCount < 2) {
    throw new Error("segmentCount must be an integer >= 2");
  }
  if (!Number.isInteger(segmentIndex) || segmentIndex < 0 || segmentIndex >= segmentCount) {
    throw new Error(`segmentIndex must be an integer in [0, ${segmentCount - 1}]`);
  }

  const clampedJitter = Math.max(-MAX_SAFE_JITTER, Math.min(MAX_SAFE_JITTER, landingJitter));
  const segmentAngleDeg = 360 / segmentCount;
  const targetCenterDeg = segmentIndex * segmentAngleDeg + segmentAngleDeg / 2;
  const jitterDeg = clampedJitter * segmentAngleDeg;
  const wholeTurns = Math.max(4, Math.floor(fullTurns));

  // Rotate forward by wholeTurns * 360, then align targetCenter with the 0° pointer at top
  const finalRotationDeg = wholeTurns * 360 + (360 - targetCenterDeg) + jitterDeg;
  const finalRotationRad = (finalRotationDeg * Math.PI) / 180;

  const resolvedSegmentIndex = resolveSegmentFromRotationDeg(finalRotationDeg, segmentCount);

  return {
    segmentAngleDeg,
    targetCenterDeg,
    jitterDeg,
    finalRotationDeg,
    finalRotationRad,
    resolvedSegmentIndex,
  };
}

/**
 * Given any cumulative wheel rotation in degrees, returns which segment index `[0..segmentCount-1]`
 * is currently under the fixed top pointer (0°).
 */
export function resolveSegmentFromRotationDeg(rotationDeg: number, segmentCount: number): number {
  const segmentAngleDeg = 360 / segmentCount;
  const normalizedWheelAngle = ((rotationDeg % 360) + 360) % 360;
  const pointerAngleOnWheel = (360 - normalizedWheelAngle) % 360;
  return Math.floor(pointerAngleOnWheel / segmentAngleDeg) % segmentCount;
}

export interface WeightedPrizeCandidate {
  id: string;
  segmentIndex: number;
  weight: number;
  /** `null` means unlimited consolation stock */
  stockRemaining: number | null;
  isActive: boolean;
}

/**
 * Pure reference implementation of weighted prize selection among eligible in-stock prizes.
 * Mirrors the server-side `fn_spin()` Postgres logic for unit testing stock exhaustion and weights.
 *
 * @param prizes List of event prizes
 * @param randomUnit Uniform random float in `[0, 1)`
 */
export function selectWeightedPrize(
  prizes: readonly WeightedPrizeCandidate[],
  randomUnit: number,
): WeightedPrizeCandidate {
  if (randomUnit < 0 || randomUnit >= 1 || Number.isNaN(randomUnit)) {
    throw new Error("randomUnit must be in [0, 1)");
  }

  const eligible = prizes.filter(
    (p) => p.isActive && p.weight > 0 && (p.stockRemaining === null || p.stockRemaining > 0),
  );

  if (eligible.length === 0) {
    throw new Error("NO_PRIZES_IN_STOCK");
  }

  const totalWeight = eligible.reduce((sum, p) => sum + p.weight, 0);
  let threshold = randomUnit * totalWeight;

  for (const prize of eligible) {
    if (threshold < prize.weight) {
      return prize;
    }
    threshold -= prize.weight;
  }

  // Floating-point boundary fallback
  const last = eligible[eligible.length - 1];
  if (!last) {
    throw new Error("NO_PRIZES_IN_STOCK");
  }
  return last;
}

/**
 * Proportionally normalizes a list of non-negative chances so active values sum to exactly `100`
 * (rounded to 1 decimal place using largest-remainder allocation).
 */
export function normalizePrizePercentages(chances: readonly number[]): number[] {
  if (chances.length === 0) {
    return [];
  }
  const sanitized = chances.map((v) => (Number.isFinite(v) && v > 0 ? v : 0));
  const total = sanitized.reduce((sum, v) => sum + v, 0);

  if (total <= 0) {
    // Equal split across all items in tenths of a percent
    const targetUnits = 1000;
    const baseUnits = Math.floor(targetUnits / sanitized.length);
    let rem = targetUnits - baseUnits * sanitized.length;
    return sanitized.map(() => {
      const bonus = rem > 0 ? 1 : 0;
      if (rem > 0) rem -= 1;
      return (baseUnits + bonus) / 10;
    });
  }

  const rawTenths = sanitized.map((v) => (v / total) * 1000);
  const floorTenths = rawTenths.map((v) => Math.floor(v));
  const usedTenths = floorTenths.reduce((sum, v) => sum + v, 0);
  let remainingTenths = 1000 - usedTenths;

  const order = rawTenths
    .map((val, idx) => ({ idx, frac: val - (floorTenths[idx] ?? 0) }))
    .sort((a, b) => b.frac - a.frac);

  for (const item of order) {
    if (remainingTenths <= 0) break;
    if ((sanitized[item.idx] ?? 0) > 0) {
      floorTenths[item.idx] = (floorTenths[item.idx] ?? 0) + 1;
      remainingTenths -= 1;
    }
  }

  return floorTenths.map((t) => t / 10);
}
