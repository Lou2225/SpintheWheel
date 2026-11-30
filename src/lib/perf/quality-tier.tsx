"use client";

import {
  type ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

export type QualityTier = "high" | "medium" | "low" | "reduced";

interface QualityContextValue {
  tier: QualityTier;
  reducedMotion: boolean;
  setTier: (tier: QualityTier) => void;
  degradeTier: () => void;
}

const QualityContext = createContext<QualityContextValue | null>(null);

/**
 * Detects initial device quality tier from `prefers-reduced-motion`,
 * `navigator.hardwareConcurrency`, and `navigator.deviceMemory` (`docs/PLAN.md` §9).
 */
function detectInitialTier(reducedMotion: boolean): QualityTier {
  if (reducedMotion) {
    return "reduced";
  }
  if (typeof window === "undefined") {
    return "high";
  }
  const nav = window.navigator as Navigator & { deviceMemory?: number };
  const cores = nav.hardwareConcurrency ?? 4;
  const memory = nav.deviceMemory ?? 4;

  if (cores <= 4 || memory <= 2) {
    return "low";
  }
  if (cores <= 6 || memory <= 4) {
    return "medium";
  }
  return "high";
}

interface QualityTierProviderProps {
  children: ReactNode;
}

/**
 * Provides `useQualityTier()` and `useReducedMotion()` to all animated & 3D components.
 */
export function QualityTierProvider({ children }: QualityTierProviderProps) {
  const [reducedMotion, setReducedMotion] = useState(false);
  const [tier, setTierState] = useState<QualityTier>("high");

  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const isReduced = mediaQuery.matches;
    setReducedMotion(isReduced);
    setTierState(detectInitialTier(isReduced));

    const handleChange = (event: MediaQueryListEvent) => {
      setReducedMotion(event.matches);
      setTierState(detectInitialTier(event.matches));
    };

    mediaQuery.addEventListener("change", handleChange);
    return () => mediaQuery.removeEventListener("change", handleChange);
  }, []);

  const setTier = useCallback((nextTier: QualityTier) => {
    setTierState(nextTier);
  }, []);

  const degradeTier = useCallback(() => {
    setTierState((current) => {
      if (current === "high") {
        return "medium";
      }
      if (current === "medium") {
        return "low";
      }
      return current;
    });
  }, []);

  const value = useMemo<QualityContextValue>(
    () => ({
      tier,
      reducedMotion,
      setTier,
      degradeTier,
    }),
    [tier, reducedMotion, setTier, degradeTier],
  );

  return <QualityContext.Provider value={value}>{children}</QualityContext.Provider>;
}

/**
 * Returns the active quality tier (`high` | `medium` | `low` | `reduced`) and controls.
 */
export function useQualityTier(): QualityContextValue {
  const ctx = useContext(QualityContext);
  if (!ctx) {
    throw new Error("useQualityTier must be used within a QualityTierProvider");
  }
  return ctx;
}

/**
 * Single source of truth for `prefers-reduced-motion` (`GEMINI.md` §7, `docs/MOTION.md` §4).
 */
export function useReducedMotion(): boolean {
  const ctx = useContext(QualityContext);
  return ctx ? ctx.reducedMotion : false;
}
