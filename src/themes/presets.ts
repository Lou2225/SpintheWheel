import { STUDIO_DEFAULT_THEME } from "./studio-default";
import type { BuiltInSceneryId, EventThemeOverrides, ThemePreset } from "./types";

export const CHRISTMAS_PAROL_THEME: ThemePreset = {
  id: "christmas",
  displayName: "Christmas — Parol Plaza",
  scenery: {
    tagline: "Snowy cobblestone plaza, pine trees, gifts & Capiz Parols",
    architectureLabel: "Snowy Parol Plaza",
    diorama: "christmas",
    particleBehavior: "snowfall",
    dynamicTimeOfDay: false,
    backdropImage: "/sceneries/christmas.webp",
    pedestalFocusX: 0.34,
    pedestalFocusY: 0.27,
    skyInnerHex: "#166534",
    skyMidHex: "#0b2c2a",
    skyOuterHex: "#070b18",
    spotlightHex: "#F5B841",
    orbColorHex: "#FEF3C7",
    pointLightHex: "#FBBF24",
    ambientIntensity: 1.0,
    surfaceGlass: "rgba(9, 24, 22, 0.72)",
  },
  tokens: {
    surfaceBase: "#071413",
    surfaceElevated: "#102825",
    accentGold: "#F5B841",
    accentAmber: "#F59E0B",
    accentPrimary: "#DC2626",
    accentSuccess: "#10B981",
    textPrimary: "#FFFBEB",
    textMuted: "#CBD5E1",
  },
  shaderUniforms: {
    skyTopHex: "#070B18",
    skyMidHex: "#0B2C2A",
    skyHorizonHex: "#166534",
    accentGlowHex: "#F5B841",
    grainIntensity: 0.024,
    pulseSpeed: 0.3,
  },
  wheelMaterials: {
    bezelHex: "#F5B841",
    bezelMetalness: 0.9,
    bezelRoughness: 0.18,
    backingPlateHex: "#180A0F",
    surfaceHighlightHex: "#FFFBEB",
    defaultSegmentPalette: ["#DC2626", "#15803D", "#E5B84B", "#0F766E", "#B91C1C", "#D97706"],
  },
};

export const NEW_YEAR_SKYDECK_THEME: ThemePreset = {
  id: "new-year",
  displayName: "New Year — Rooftop Skydeck",
  scenery: {
    tagline: "Obsidian rooftop deck, city skyline, spotlights & fireworks",
    architectureLabel: "Midnight Rooftop Skydeck",
    diorama: "new-year",
    particleBehavior: "sparklers",
    dynamicTimeOfDay: false,
    backdropImage: "/sceneries/new-year.webp",
    pedestalFocusX: 0.31,
    pedestalFocusY: 0.24,
    skyInnerHex: "#312e81",
    skyMidHex: "#1e1b4b",
    skyOuterHex: "#050714",
    spotlightHex: "#FDE68A",
    orbColorHex: "#FDE68A",
    pointLightHex: "#FDE68A",
    ambientIntensity: 1.02,
    surfaceGlass: "rgba(11, 14, 34, 0.74)",
  },
  tokens: {
    surfaceBase: "#050714",
    surfaceElevated: "#131738",
    accentGold: "#FDE68A",
    accentAmber: "#F59E0B",
    accentPrimary: "#6366F1",
    accentSuccess: "#10B981",
    textPrimary: "#F8FAFC",
    textMuted: "#A5B4FC",
  },
  shaderUniforms: {
    skyTopHex: "#050714",
    skyMidHex: "#1E1B4B",
    skyHorizonHex: "#312E81",
    accentGlowHex: "#FDE68A",
    grainIntensity: 0.022,
    pulseSpeed: 0.48,
  },
  wheelMaterials: {
    bezelHex: "#FDE68A",
    bezelMetalness: 0.93,
    bezelRoughness: 0.14,
    backingPlateHex: "#0A0D1C",
    surfaceHighlightHex: "#FFFFFF",
    defaultSegmentPalette: ["#F59E0B", "#4F46E5", "#FDE68A", "#0EA5E9", "#8B5CF6", "#D97706"],
  },
};

export const BIRTHDAY_CARNIVAL_THEME: ThemePreset = {
  id: "birthday",
  displayName: "Birthday — Carnival Stage",
  scenery: {
    tagline: "Tiered celebration stage, giant gifts, balloons & confetti",
    architectureLabel: "Carnival Gift Stage",
    diorama: "birthday",
    particleBehavior: "confetti",
    dynamicTimeOfDay: false,
    backdropImage: "/sceneries/birthday.webp",
    pedestalFocusX: 0.31,
    pedestalFocusY: 0.34,
    skyInnerHex: "#a21caf",
    skyMidHex: "#581c87",
    skyOuterHex: "#140826",
    spotlightHex: "#F472B6",
    orbColorHex: "#FBCFE8",
    pointLightHex: "#F472B6",
    ambientIntensity: 1.1,
    surfaceGlass: "rgba(28, 12, 46, 0.72)",
  },
  tokens: {
    surfaceBase: "#140826",
    surfaceElevated: "#291247",
    accentGold: "#FBCFE8",
    accentAmber: "#FBBF24",
    accentPrimary: "#EC4899",
    accentSuccess: "#22D3EE",
    textPrimary: "#FFF5FA",
    textMuted: "#E9D5FF",
  },
  shaderUniforms: {
    skyTopHex: "#140826",
    skyMidHex: "#581C87",
    skyHorizonHex: "#A21CAF",
    accentGlowHex: "#F472B6",
    grainIntensity: 0.02,
    pulseSpeed: 0.42,
  },
  wheelMaterials: {
    bezelHex: "#F472B6",
    bezelMetalness: 0.84,
    bezelRoughness: 0.2,
    backingPlateHex: "#1A0B24",
    surfaceHighlightHex: "#FFF5FA",
    defaultSegmentPalette: ["#EC4899", "#06B6D4", "#F59E0B", "#8B5CF6", "#10B981", "#F43F5E"],
  },
};

export const HALLOWEEN_ALTAR_THEME: ThemePreset = {
  id: "halloween",
  displayName: "Halloween — Haunted Altar",
  scenery: {
    tagline: "Gothic stone altar, bubbling purple well & jack-o'-lanterns",
    architectureLabel: "Gothic Altar & Well",
    diorama: "halloween",
    particleBehavior: "spooky-mist",
    dynamicTimeOfDay: false,
    backdropImage: "/sceneries/halloween.webp",
    pedestalFocusX: 0.33,
    pedestalFocusY: 0.32,
    skyInnerHex: "#6b21a8",
    skyMidHex: "#2e1065",
    skyOuterHex: "#090412",
    spotlightHex: "#F97316",
    orbColorHex: "#C084FC",
    pointLightHex: "#F97316",
    ambientIntensity: 0.92,
    surfaceGlass: "rgba(18, 8, 28, 0.78)",
  },
  tokens: {
    surfaceBase: "#090412",
    surfaceElevated: "#1D0B30",
    accentGold: "#FB923C",
    accentAmber: "#F97316",
    accentPrimary: "#9333EA",
    accentSuccess: "#A855F7",
    textPrimary: "#FAF5FF",
    textMuted: "#D8B4FE",
  },
  shaderUniforms: {
    skyTopHex: "#090412",
    skyMidHex: "#2E1065",
    skyHorizonHex: "#6B21A8",
    accentGlowHex: "#F97316",
    grainIntensity: 0.032,
    pulseSpeed: 0.34,
  },
  wheelMaterials: {
    bezelHex: "#F97316",
    bezelMetalness: 0.74,
    bezelRoughness: 0.34,
    backingPlateHex: "#120919",
    surfaceHighlightHex: "#FED7AA",
    defaultSegmentPalette: ["#F97316", "#7E22CE", "#EA580C", "#4C1D95", "#F59E0B", "#9333EA"],
  },
};

export const WISHING_POND_THEME: ThemePreset = {
  id: "wishing-pond",
  displayName: "Enchanted Wishing Pond",
  scenery: {
    tagline: "Glowing stone wishing well, rippling koi pond & fireflies",
    architectureLabel: "Wishing Well & Koi Pond",
    diorama: "wishing-pond",
    particleBehavior: "fireflies",
    dynamicTimeOfDay: false,
    backdropImage: "/sceneries/wishing-pond.webp",
    pedestalFocusX: 0.32,
    pedestalFocusY: 0.32,
    skyInnerHex: "#0f766e",
    skyMidHex: "#115e59",
    skyOuterHex: "#04161f",
    spotlightHex: "#FBBF24",
    orbColorHex: "#FDE68A",
    pointLightHex: "#2DD4BF",
    ambientIntensity: 1.04,
    surfaceGlass: "rgba(5, 24, 30, 0.72)",
  },
  tokens: {
    surfaceBase: "#04161F",
    surfaceElevated: "#0A2D36",
    accentGold: "#FBBF24",
    accentAmber: "#F59E0B",
    accentPrimary: "#14B8A6",
    accentSuccess: "#34D399",
    textPrimary: "#F0FDFA",
    textMuted: "#99F6E4",
  },
  shaderUniforms: {
    skyTopHex: "#04161F",
    skyMidHex: "#115E59",
    skyHorizonHex: "#0F766E",
    accentGlowHex: "#FBBF24",
    grainIntensity: 0.022,
    pulseSpeed: 0.28,
  },
  wheelMaterials: {
    bezelHex: "#D97706",
    bezelMetalness: 0.82,
    bezelRoughness: 0.24,
    backingPlateHex: "#06181A",
    surfaceHighlightHex: "#FEF3C7",
    defaultSegmentPalette: ["#14B8A6", "#D97706", "#0284C7", "#10B981", "#F59E0B", "#0D9488"],
  },
};

export const BUILT_IN_SCENERY_PRESETS: readonly ThemePreset[] = [
  STUDIO_DEFAULT_THEME,
  CHRISTMAS_PAROL_THEME,
  NEW_YEAR_SKYDECK_THEME,
  BIRTHDAY_CARNIVAL_THEME,
  HALLOWEEN_ALTAR_THEME,
  WISHING_POND_THEME,
];

const BUILT_IN_PRESET_MAP: Record<string, ThemePreset> = {
  "studio-default": STUDIO_DEFAULT_THEME,
  "gabi-ng-parol": CHRISTMAS_PAROL_THEME,
  christmas: CHRISTMAS_PAROL_THEME,
  "new-year": NEW_YEAR_SKYDECK_THEME,
  birthday: BIRTHDAY_CARNIVAL_THEME,
  halloween: HALLOWEEN_ALTAR_THEME,
  "wishing-pond": WISHING_POND_THEME,
};

/**
 * Zero-dependency normalizer mapping any persisted `events.theme_preset` string
 * (including legacy `"gabi-ng-parol"`) to a valid `BuiltInSceneryId`.
 */
export function normalizeBuiltInSceneryId(raw: unknown): BuiltInSceneryId {
  if (typeof raw === "string") {
    const match = BUILT_IN_PRESET_MAP[raw];
    if (match) {
      return match.id;
    }
  }
  return "studio-default";
}

/**
 * Resolves the active built-in `ThemePreset` from `events.theme_preset` and optional token overrides.
 * Maps legacy `"gabi-ng-parol"` to Christmas — Parol Plaza and falls back safely to Studio Classic.
 */
export function resolveEventThemePreset(
  presetId?: string | null,
  overrides?: EventThemeOverrides | null,
): ThemePreset {
  const base = (presetId && BUILT_IN_PRESET_MAP[presetId]) || STUDIO_DEFAULT_THEME;
  if (!overrides) {
    return base;
  }
  return {
    ...base,
    tokens: {
      ...base.tokens,
      ...(overrides.surfaceBase ? { surfaceBase: overrides.surfaceBase } : {}),
      ...(overrides.surfaceElevated ? { surfaceElevated: overrides.surfaceElevated } : {}),
      ...(overrides.accentGold ? { accentGold: overrides.accentGold } : {}),
      ...(overrides.accentAmber ? { accentAmber: overrides.accentAmber } : {}),
      ...(overrides.accentPrimary ? { accentPrimary: overrides.accentPrimary } : {}),
      ...(overrides.accentSuccess ? { accentSuccess: overrides.accentSuccess } : {}),
      ...(overrides.textPrimary ? { textPrimary: overrides.textPrimary } : {}),
    },
  };
}
