export type BuiltInSceneryId =
  | "studio-default"
  | "christmas"
  | "new-year"
  | "birthday"
  | "halloween"
  | "wishing-pond";

export type DioramaStyle =
  | "studio"
  | "christmas"
  | "new-year"
  | "birthday"
  | "halloween"
  | "wishing-pond";

export type ParticleBehavior =
  | "rising-orbs"
  | "snowfall"
  | "sparklers"
  | "confetti"
  | "spooky-mist"
  | "fireflies";

export interface EventThemeOverrides {
  surfaceBase?: string;
  surfaceElevated?: string;
  accentGold?: string;
  accentAmber?: string;
  accentPrimary?: string;
  accentSuccess?: string;
  textPrimary?: string;
}

/**
 * Theme-agnostic contract for all visual and 3D stage scenery presets.
 * Components consume `ThemePreset` rather than importing a preset folder directly.
 */
export interface ThemePreset {
  id: BuiltInSceneryId;
  displayName: string;
  scenery: {
    tagline: string;
    architectureLabel: string;
    diorama: DioramaStyle;
    particleBehavior: ParticleBehavior;
    dynamicTimeOfDay: boolean;
    /** Optional high-detail wheel-less painted scenery WebP rendered inside the WebGL canvas */
    backdropImage?: string;
    /** Normalized horizontal center `[0..1]` of the painted pedestal for responsive framing */
    pedestalFocusX?: number;
    /** Normalized vertical pedestal glow position `[0..1]` from bottom in GLSL UV space */
    pedestalFocusY?: number;
    skyInnerHex: string;
    skyMidHex: string;
    skyOuterHex: string;
    spotlightHex: string;
    orbColorHex: string;
    pointLightHex: string;
    ambientIntensity: number;
    surfaceGlass: string;
  };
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
