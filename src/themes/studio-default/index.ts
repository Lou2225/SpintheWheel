import type { ThemePreset } from "../types";

/**
 * Studio Classic 3D Preset — Floating obsidian ring dais, dynamic Time-of-Day sky,
 * brushed champagne gold rim, and floating geometric gems suitable for any event.
 */
export const STUDIO_DEFAULT_THEME: ThemePreset = {
  id: "studio-default",
  displayName: "Studio Classic",
  scenery: {
    tagline: "Dynamic Time-of-Day sky & floating gems",
    architectureLabel: "Floating Obsidian Dais",
    diorama: "studio",
    particleBehavior: "rising-orbs",
    dynamicTimeOfDay: true,
    skyInnerHex: "#0b8a78",
    skyMidHex: "#044e3b",
    skyOuterHex: "#011411",
    spotlightHex: "#E5B84B",
    orbColorHex: "#FDE68A",
    pointLightHex: "#F5B841",
    ambientIntensity: 1.05,
    surfaceGlass: "rgba(6, 22, 34, 0.66)",
  },
  tokens: {
    surfaceBase: "#06131C",
    surfaceElevated: "#0F2537",
    accentGold: "#E5B84B",
    accentAmber: "#F59E0B",
    accentPrimary: "#3B82F6",
    accentSuccess: "#10B981",
    textPrimary: "#F8FAFC",
    textMuted: "#94A3B8",
  },
  shaderUniforms: {
    skyTopHex: "#070A12",
    skyMidHex: "#0F172A",
    skyHorizonHex: "#1E293B",
    accentGlowHex: "#E5B84B",
    grainIntensity: 0.025,
    pulseSpeed: 0.35,
  },
  wheelMaterials: {
    bezelHex: "#E5B84B",
    bezelMetalness: 0.88,
    bezelRoughness: 0.2,
    backingPlateHex: "#090D16",
    surfaceHighlightHex: "#F8FAFC",
    defaultSegmentPalette: ["#E5B84B", "#3B82F6", "#10B981", "#6366F1", "#8B5CF6", "#14B8A6"],
  },
};
