/**
 * Theme-agnostic contract for all visual and 3D stage presets.
 * Components consume `ThemePreset` rather than importing a preset folder directly.
 */
export interface ThemePreset {
  id: string;
  displayName: string;
  tokens: {
    surfaceBase: string;
    surfaceElevated: string;
    accentGold: string;
    accentAmber: string;
    accentPrimary: string;
    accentSuccess: string;
    textPrimary: string;
    textMuted: string;
  };
  shaderUniforms: {
    skyTopHex: string;
    skyMidHex: string;
    skyHorizonHex: string;
    accentGlowHex: string;
    grainIntensity: number;
    pulseSpeed: number;
  };
  wheelMaterials: {
    bezelHex: string;
    bezelMetalness: number;
    bezelRoughness: number;
    backingPlateHex: string;
    surfaceHighlightHex: string;
    defaultSegmentPalette: readonly string[];
  };
}
