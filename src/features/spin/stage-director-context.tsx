"use client";

import { fetchPublicEventStateAction } from "@/features/spin/actions";
import {
  DEFAULT_EVENT_PRIZES,
  type DynamicEventConfig,
  type PrizeTierItem,
} from "@/features/spin/server-store";
import { subscribeLiveSync } from "@/lib/supabase/live-sync";
import {
  BUILT_IN_SCENERY_PRESETS,
  type BuiltInSceneryId,
  type ThemePreset,
  resolveEventThemePreset,
} from "@/themes";
import {
  type ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

export type StageMode =
  | "backdrop"
  | "confirm"
  | "entering"
  | "wall"
  | "ready"
  | "spinning"
  | "landed";

export type TimeOfDayPhase = "dawn" | "morning" | "midday" | "afternoon" | "twilight" | "night";

export interface SkyPalette {
  id: string;
  phase: TimeOfDayPhase;
  label: string;
  inner: string;
  mid: string;
  outer: string;
  accentHex: string;
  surfaceGlass: string;
  ambientIntensity: number;
}

const TIME_OF_DAY_PALETTES: Record<TimeOfDayPhase, readonly SkyPalette[]> = {
  dawn: [
    {
      id: "dawn-rose",
      phase: "dawn",
      label: "Sunrise Horizon",
      inner: "#f43f5e",
      mid: "#9f1239",
      outer: "#1e1b4b",
      accentHex: "#FBBF24",
      surfaceGlass: "rgba(24, 12, 28, 0.66)",
      ambientIntensity: 0.95,
    },
    {
      id: "dawn-peach",
      phase: "dawn",
      label: "Morning Gold",
      inner: "#fb923c",
      mid: "#9a3412",
      outer: "#172554",
      accentHex: "#FDE047",
      surfaceGlass: "rgba(20, 16, 32, 0.66)",
      ambientIntensity: 1.0,
    },
  ],
  morning: [
    {
      id: "morning-sky",
      phase: "morning",
      label: "Daylight Sky",
      inner: "#38bdf8",
      mid: "#0284c7",
      outer: "#0c4a6e",
      accentHex: "#FDE047",
      surfaceGlass: "rgba(7, 28, 48, 0.62)",
      ambientIntensity: 1.15,
    },
    {
      id: "morning-aqua",
      phase: "morning",
      label: "Daylight Breeze",
      inner: "#2dd4bf",
      mid: "#0d9488",
      outer: "#064e3b",
      accentHex: "#FEF08A",
      surfaceGlass: "rgba(6, 32, 36, 0.62)",
      ambientIntensity: 1.15,
    },
  ],
  midday: [
    {
      id: "midday-azure",
      phase: "midday",
      label: "Solar Azure",
      inner: "#0ea5e9",
      mid: "#0369a1",
      outer: "#082f49",
      accentHex: "#FACC15",
      surfaceGlass: "rgba(8, 28, 46, 0.64)",
      ambientIntensity: 1.12,
    },
    {
      id: "midday-emerald",
      phase: "midday",
      label: "Emerald Daylight",
      inner: "#10b981",
      mid: "#047857",
      outer: "#064e3b",
      accentHex: "#FDE047",
      surfaceGlass: "rgba(6, 30, 26, 0.64)",
      ambientIntensity: 1.1,
    },
  ],
  afternoon: [
    {
      id: "afternoon-sunset",
      phase: "afternoon",
      label: "Sunset Golden Hour",
      inner: "#f97316",
      mid: "#9a3412",
      outer: "#1c1917",
      accentHex: "#FBBF24",
      surfaceGlass: "rgba(24, 12, 10, 0.68)",
      ambientIntensity: 1.02,
    },
    {
      id: "afternoon-coral",
      phase: "afternoon",
      label: "Coral Sunset",
      inner: "#ea580c",
      mid: "#881337",
      outer: "#1e1b4b",
      accentHex: "#FB923C",
      surfaceGlass: "rgba(22, 10, 24, 0.68)",
      ambientIntensity: 0.98,
    },
    {
      id: "afternoon-amber",
      phase: "afternoon",
      label: "Amber Horizon",
      inner: "#d97706",
      mid: "#7c2d12",
      outer: "#0f172a",
      accentHex: "#F59E0B",
      surfaceGlass: "rgba(18, 12, 18, 0.68)",
      ambientIntensity: 0.98,
    },
  ],
  twilight: [
    {
      id: "twilight-amethyst",
      phase: "twilight",
      label: "Twilight Amethyst",
      inner: "#6d28d9",
      mid: "#312e81",
      outer: "#090d16",
      accentHex: "#C084FC",
      surfaceGlass: "rgba(12, 10, 28, 0.7)",
      ambientIntensity: 0.92,
    },
    {
      id: "twilight-indigo",
      phase: "twilight",
      label: "Indigo Dusk",
      inner: "#4338ca",
      mid: "#1e1b4b",
      outer: "#030712",
      accentHex: "#818CF8",
      surfaceGlass: "rgba(10, 12, 28, 0.7)",
      ambientIntensity: 0.9,
    },
  ],
  night: [
    {
      id: "night-emerald",
      phase: "night",
      label: "Midnight Emerald",
      inner: "#0b8a78",
      mid: "#044e3b",
      outer: "#011411",
      accentHex: "#E5B84B",
      surfaceGlass: "rgba(6, 20, 24, 0.72)",
      ambientIntensity: 0.88,
    },
    {
      id: "night-sapphire",
      phase: "night",
      label: "Starlight Sapphire",
      inner: "#0b4f8a",
      mid: "#04294e",
      outer: "#010c14",
      accentHex: "#38BDF8",
      surfaceGlass: "rgba(6, 16, 28, 0.72)",
      ambientIntensity: 0.88,
    },
    {
      id: "night-obsidian",
      phase: "night",
      label: "Obsidian Night",
      inner: "#1e293b",
      mid: "#0f172a",
      outer: "#020617",
      accentHex: "#E5B84B",
      surfaceGlass: "rgba(8, 14, 24, 0.74)",
      ambientIntensity: 0.85,
    },
  ],
};

const FALLBACK_PALETTE: SkyPalette = {
  id: "afternoon-sunset",
  phase: "afternoon",
  label: "Sunset Golden Hour",
  inner: "#f97316",
  mid: "#9a3412",
  outer: "#1c1917",
  accentHex: "#FBBF24",
  surfaceGlass: "rgba(24, 12, 10, 0.68)",
  ambientIntensity: 1.02,
};

/**
 * Resolves the current Time-of-Day phase from the local hour (`0..23`).
 */
export function resolveTimeOfDayPhase(hour = new Date().getHours()): TimeOfDayPhase {
  if (hour >= 5 && hour < 8) {
    return "dawn";
  }
  if (hour >= 8 && hour < 12) {
    return "morning";
  }
  if (hour >= 12 && hour < 16) {
    return "midday";
  }
  if (hour >= 16 && hour < 18.5) {
    return "afternoon";
  }
  if (hour >= 18 && hour < 21) {
    return "twilight";
  }
  return "night";
}

/** Interval for subtle overtime sky color variation within the active time-of-day phase */
const AUTO_COLOR_CYCLE_MS = 14_000;

export interface ActiveSpinTarget {
  prizeId?: string;
  segmentIndex: number;
  landingJitter: number;
  onSpinComplete?: () => void;
}

interface StageDirectorContextValue {
  mode: StageMode;
  timePhase: TimeOfDayPhase;
  skyPalette: SkyPalette;
  activeTheme: ThemePreset;
  accentHex: string;
  transitionBurstId: number;
  spinTarget: ActiveSpinTarget | null;
  activePrizes: readonly PrizeTierItem[];
  eventConfig: DynamicEventConfig | null;
  setMode: (mode: StageMode) => void;
  refreshPublicEventState: (eventId?: string) => Promise<void>;
  restoreLandedSpinTarget: (target: ActiveSpinTarget) => void;
  triggerRouletteEntryScene: (onArrived?: () => void) => void;
  triggerWheelSpin: (target: ActiveSpinTarget) => void;
}

const StageDirectorContext = createContext<StageDirectorContextValue | null>(null);

function applySkyPaletteToDocument(palette: SkyPalette): void {
  if (typeof document === "undefined") {
    return;
  }
  const root = document.documentElement;
  root.style.setProperty("--bg-inner", palette.inner);
  root.style.setProperty("--bg-mid", palette.mid);
  root.style.setProperty("--bg-outer", palette.outer);
  root.style.setProperty("--color-surface-glass", palette.surfaceGlass);
}

export function StageDirectorProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<StageMode>("backdrop");
  const [timePhase, setTimePhase] = useState<TimeOfDayPhase>("afternoon");
  const [variantIndex, setVariantIndex] = useState(0);
  const [transitionBurstId, setTransitionBurstId] = useState(0);
  const [spinTarget, setSpinTarget] = useState<ActiveSpinTarget | null>(null);
  const [activePrizes, setActivePrizes] = useState<readonly PrizeTierItem[]>(DEFAULT_EVENT_PRIZES);
  const [eventConfig, setEventConfig] = useState<DynamicEventConfig | null>(null);
  const [previewSceneryId, setPreviewSceneryId] = useState<BuiltInSceneryId | null>(null);
  const trackedEventIdRef = useRef<string | undefined>(undefined);
  const modeRef = useRef<StageMode>(mode);
  modeRef.current = mode;

  const refreshPublicEventState = useCallback(async (eventId?: string) => {
    const targetId = eventId ?? trackedEventIdRef.current;
    if (eventId) {
      trackedEventIdRef.current = eventId;
    }
    const res = await fetchPublicEventStateAction(targetId);
    if (res.ok) {
      if (res.data.prizes.length >= 2) {
        setActivePrizes(res.data.prizes);
      }
      setEventConfig(res.data.event);
      if (res.data.event.id && !trackedEventIdRef.current) {
        trackedEventIdRef.current = res.data.event.id;
      }
    }
  }, []);

  const activeTheme = useMemo(
    () => resolveEventThemePreset(previewSceneryId ?? eventConfig?.themePreset),
    [previewSceneryId, eventConfig?.themePreset],
  );

  // Sync with the user's real-world local clock and dynamic event config on mount
  useEffect(() => {
    const currentPhase = resolveTimeOfDayPhase(new Date().getHours());
    setTimePhase(currentPhase);
    if (typeof window !== "undefined") {
      const param = new URLSearchParams(window.location.search).get("previewScenery");
      const matched = BUILT_IN_SCENERY_PRESETS.find((p) => p.id === param);
      if (matched) {
        setPreviewSceneryId(matched.id);
      }
    }
    void refreshPublicEventState();

    // Real-time event & prize updates on open guest tabs (never interrupts an active spin)
    let pendingWhileHidden = false;
    const safeRefresh = () => {
      if (modeRef.current === "spinning" || modeRef.current === "entering") {
        return;
      }
      if (typeof document !== "undefined" && document.hidden) {
        pendingWhileHidden = true;
        return;
      }
      void refreshPublicEventState();
    };

    const handleVisibility = () => {
      if (!document.hidden && pendingWhileHidden) {
        pendingWhileHidden = false;
        safeRefresh();
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);
    const unsubscribeLive = subscribeLiveSync((kind) => {
      if (kind === "event") {
        safeRefresh();
      }
    });
    const fallbackTimer = window.setInterval(safeRefresh, 15_000);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      unsubscribeLive();
      window.clearInterval(fallbackTimer);
    };
  }, [refreshPublicEventState]);

  const currentPhaseList = TIME_OF_DAY_PALETTES[timePhase];
  const timeOfDayPalette =
    currentPhaseList[variantIndex % currentPhaseList.length] ?? FALLBACK_PALETTE;

  const activePalette = useMemo<SkyPalette>(() => {
    if (activeTheme.scenery.dynamicTimeOfDay) {
      return timeOfDayPalette;
    }
    return {
      id: `scenery-${activeTheme.id}`,
      phase: timePhase,
      label: activeTheme.displayName,
      inner: activeTheme.scenery.skyInnerHex,
      mid: activeTheme.scenery.skyMidHex,
      outer: activeTheme.scenery.skyOuterHex,
      accentHex: activeTheme.scenery.pointLightHex,
      surfaceGlass: activeTheme.scenery.surfaceGlass,
      ambientIntensity: activeTheme.scenery.ambientIntensity,
    };
  }, [activeTheme, timeOfDayPalette, timePhase]);

  useEffect(() => {
    applySkyPaletteToDocument(activePalette);
  }, [activePalette]);

  const advanceSkyPalette = useCallback(() => {
    if (activeTheme.scenery.dynamicTimeOfDay) {
      const freshPhase = resolveTimeOfDayPhase(new Date().getHours());
      setTimePhase(freshPhase);
      setVariantIndex((prev) => {
        const list = TIME_OF_DAY_PALETTES[freshPhase];
        return (prev + 1) % list.length;
      });
    }
    setTransitionBurstId((c) => c + 1);
  }, [activeTheme.scenery.dynamicTimeOfDay]);

  // Automatically shift across sub-palettes of the current time-of-day over time
  // when using the dynamic Studio Classic scenery.
  useEffect(() => {
    if (!activeTheme.scenery.dynamicTimeOfDay) {
      return;
    }
    const timer = window.setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) {
        return;
      }
      if (mode === "spinning" || mode === "entering") {
        return;
      }
      advanceSkyPalette();
    }, AUTO_COLOR_CYCLE_MS);

    return () => window.clearInterval(timer);
  }, [mode, advanceSkyPalette, activeTheme.scenery.dynamicTimeOfDay]);

  const triggerRouletteEntryScene = useCallback(
    (onArrived?: () => void) => {
      setMode("entering");
      advanceSkyPalette();
      window.setTimeout(() => {
        setMode("ready");
        onArrived?.();
      }, 1450);
    },
    [advanceSkyPalette],
  );

  const triggerWheelSpin = useCallback((target: ActiveSpinTarget) => {
    setSpinTarget(target);
    setMode("spinning");
  }, []);

  const restoreLandedSpinTarget = useCallback((target: ActiveSpinTarget) => {
    setSpinTarget(target);
    setMode("landed");
  }, []);

  const value = useMemo<StageDirectorContextValue>(
    () => ({
      mode,
      timePhase,
      skyPalette: activePalette,
      activeTheme,
      accentHex: activePalette.accentHex,
      transitionBurstId,
      spinTarget,
      activePrizes,
      eventConfig,
      setMode,
      refreshPublicEventState,
      restoreLandedSpinTarget,
      triggerRouletteEntryScene,
      triggerWheelSpin,
    }),
    [
      mode,
      timePhase,
      activePalette,
      activeTheme,
      transitionBurstId,
      spinTarget,
      activePrizes,
      eventConfig,
      refreshPublicEventState,
      restoreLandedSpinTarget,
      triggerRouletteEntryScene,
      triggerWheelSpin,
    ],
  );

  return <StageDirectorContext.Provider value={value}>{children}</StageDirectorContext.Provider>;
}

export function useStageDirector(): StageDirectorContextValue {
  const ctx = useContext(StageDirectorContext);
  if (!ctx) {
    throw new Error("useStageDirector must be used within a StageDirectorProvider");
  }
  return ctx;
}
