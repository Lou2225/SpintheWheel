import { STUDIO_DEFAULT_THEME } from "./studio-default";
import type { ThemePreset } from "./types";

export type { ThemePreset } from "./types";

const PRESETS: Record<string, ThemePreset> = {
  [STUDIO_DEFAULT_THEME.id]: STUDIO_DEFAULT_THEME,
};

/**
 * Resolves a theme preset by ID with optional token overrides from event config.
 * Always falls back safely to "Studio Default".
 */
export function resolveThemePreset(
  presetId?: string | null,
  tokenOverrides?: Partial<ThemePreset["tokens"]> | null,
): ThemePreset {
  const base = (presetId && PRESETS[presetId]) || STUDIO_DEFAULT_THEME;
  if (!tokenOverrides) {
    return base;
  }
  return {
    ...base,
    tokens: {
      ...base.tokens,
      ...tokenOverrides,
    },
  };
}
