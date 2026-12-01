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
  /** Optional cash amount (integer pesos) used when `remainingBudgetPhp` is enforced */
  amountPhp?: number;
  /** Optional outcome kind (`cash` | `item` | `try_again` | `no_prize`) */
  rewardType?: "cash" | "item" | "try_again" | "no_prize";
}

/**
 * Pure reference implementation of weighted prize selection among eligible in-stock
 * and budget-eligible prizes. Mirrors the server-side `fn_spin()` Postgres logic.
 *
 * @param prizes List of event prizes
 * @param randomUnit Uniform random float in `[0, 1)`
 * @param remainingBudgetPhp Optional remaining cash budget in pesos (`null`/`undefined` = uncapped)
 */
export function selectWeightedPrize(
  prizes: readonly WeightedPrizeCandidate[],
  randomUnit: number,
  remainingBudgetPhp?: number | null,
): WeightedPrizeCandidate {
  if (randomUnit < 0 || randomUnit >= 1 || Number.isNaN(randomUnit)) {
    throw new Error("randomUnit must be in [0, 1)");
  }

  const enforceBudget =
    remainingBudgetPhp !== undefined &&
    remainingBudgetPhp !== null &&
    Number.isFinite(remainingBudgetPhp);

  const eligible = prizes.filter((p) => {
    if (!p.isActive || p.weight <= 0) {
      return false;
    }
    if (p.stockRemaining !== null && p.stockRemaining <= 0) {
      return false;
    }
    if (enforceBudget) {
      const rType = p.rewardType ?? "cash";
      if (rType === "cash" && (p.amountPhp ?? 0) > remainingBudgetPhp) {
        return false;
      }
    }
    return true;
  });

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

export const MAX_WHEEL_SLOTS_PER_PRIZE = 6;

export interface WheelSlotSource {
  id: string;
  wheelSlots?: number;
}

export interface ExpandedWheelSlot<T extends WheelSlotSource> {
  slotKey: string;
  slotIndex: number;
  prizeIndex: number;
  copyIndex: number;
  totalCopies: number;
  prize: T;
}

export function clampWheelSlots(raw: unknown): number {
  const num = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(num)) {
    return 1;
  }
  return Math.max(1, Math.min(MAX_WHEEL_SLOTS_PER_PRIZE, Math.round(num)));
}

function cyclicDistance(a: number, b: number, n: number): number {
  const diff = Math.abs(a - b);
  return Math.min(diff, n - diff);
}

/**
 * Expands unique prizes into visual wheel wedges according to each prize's `wheelSlots` (1..6),
 * placing copies of the same prize maximally spaced around the wheel (e.g. 2 copies of ₱20 land
 * on exact opposite sides 180° apart; 3 copies land ~120° apart) without duplicating prize rows.
 */
export function expandPrizesToWheelSlots<T extends WheelSlotSource>(
  prizes: readonly T[],
): ExpandedWheelSlot<T>[] {
  if (prizes.length === 0) {
    return [];
  }

  const normalized = prizes.map((prize, prizeIndex) => ({
    prize,
    prizeIndex,
    copies: clampWheelSlots(prize.wheelSlots ?? 1),
  }));

  const totalSlots = normalized.reduce((sum, item) => sum + item.copies, 0);
  const placed: (ExpandedWheelSlot<T> | null)[] = Array.from({ length: totalSlots }, () => null);
  const occupiedIndices: number[] = [];

  // Place prizes with the highest repeat counts first so opposite-side symmetry is guaranteed
  const placementOrder = [...normalized].sort((a, b) => {
    if (b.copies !== a.copies) return b.copies - a.copies;
    return a.prizeIndex - b.prizeIndex;
  });

  const findNearestFree = (ideal: number): number => {
    const start = ((ideal % totalSlots) + totalSlots) % totalSlots;
    if (placed[start] === null) return start;
    for (let offset = 1; offset < totalSlots; offset++) {
      const right = (start + offset) % totalSlots;
      if (placed[right] === null) return right;
      const left = (start - offset + totalSlots) % totalSlots;
      if (placed[left] === null) return left;
    }
    return 0;
  };

  for (const item of placementOrder) {
    // Pick starting slot that maximizes distance from already-placed multi-copy slots
    let startSlot = 0;
    if (occupiedIndices.length === 0) {
      startSlot = 0;
    } else if (item.copies > 1) {
      let bestDist = -1;
      for (let candidate = 0; candidate < totalSlots; candidate++) {
        if (placed[candidate] !== null) continue;
        let minDist = totalSlots;
        for (const occ of occupiedIndices) {
          const d = cyclicDistance(candidate, occ, totalSlots);
          if (d < minDist) minDist = d;
        }
        if (minDist > bestDist) {
          bestDist = minDist;
          startSlot = candidate;
        }
      }
    } else {
      startSlot = placed.findIndex((s) => s === null);
      if (startSlot === -1) startSlot = 0;
    }

    for (let copyIdx = 0; copyIdx < item.copies; copyIdx++) {
      const ideal = (startSlot + Math.round((copyIdx * totalSlots) / item.copies)) % totalSlots;
      const targetIdx = findNearestFree(ideal);
      placed[targetIdx] = {
        slotKey: `${item.prize.id}::copy-${copyIdx}`,
        slotIndex: targetIdx,
        prizeIndex: item.prizeIndex,
        copyIndex: copyIdx,
        totalCopies: item.copies,
        prize: item.prize,
      };
      occupiedIndices.push(targetIdx);
    }
  }

  return placed.filter((slot): slot is ExpandedWheelSlot<T> => slot !== null);
}

/**
 * Deterministically maps a server-authoritative winning prize (`winningPrizeIndex` / `winningPrizeId`)
 * to one of its visual wedge slots on the expanded wheel using `landingJitter`, preserving 100%
 * idempotent landings across refreshes.
 */
export function resolveVisualSlotIndexForPrize<T extends WheelSlotSource>(
  slots: readonly ExpandedWheelSlot<T>[],
  winningPrizeIndex: number,
  landingJitter: number,
  winningPrizeId?: string,
): number {
  if (slots.length === 0) {
    return 0;
  }
  const byId = winningPrizeId ? slots.filter((s) => s.prize.id === winningPrizeId) : [];
  const matching = byId.length > 0 ? byId : slots.filter((s) => s.prizeIndex === winningPrizeIndex);
  if (matching.length === 0) {
    return Math.max(0, Math.min(slots.length - 1, winningPrizeIndex));
  }
  const deterministicIdx =
    Math.abs(Math.round((Number.isFinite(landingJitter) ? landingJitter + 1 : 0) * 1000)) %
    matching.length;
  return matching[deterministicIdx]?.slotIndex ?? matching[0]?.slotIndex ?? 0;
}
