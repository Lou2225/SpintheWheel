/**
 * Shared animation duration and easing tokens (`docs/MOTION.md` §2).
 * Never hardcode magic timing numbers inside components or timelines.
 */
export const MOTION_DURATIONS = {
  /** 120ms — Hover, press */
  MICRO_MS: 120,
  /** 240ms — Toggles, small reveals */
  SHORT_MS: 240,
  /** 480ms — Cards, page transitions */
  MEDIUM_MS: 480,
  /** 900ms — Scene transitions */
  LONG_MS: 900,
  /** 1800ms — Entry form → 3D Spin Stage dissolve & converge */
  ENTRY_TO_SPIN_MS: 1800,
  /** 6000–8000ms — Full wheel spin duration bounds */
  SPIN_MIN_MS: 6000,
  SPIN_MAX_MS: 8000,
} as const;

export const MOTION_EASINGS = {
  OUT_CINEMATIC: [0.16, 1, 0.3, 1] as const,
  IN_CINEMATIC: [0.7, 0, 0.84, 0] as const,
  SPRING_SOFT: { type: "spring" as const, stiffness: 120, damping: 18 },
  SPRING_SNAPPY: { type: "spring" as const, stiffness: 400, damping: 30 },
} as const;
