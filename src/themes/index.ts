export {
  BIRTHDAY_CARNIVAL_THEME,
  BUILT_IN_SCENERY_PRESETS,
  CHRISTMAS_PAROL_THEME,
  HALLOWEEN_ALTAR_THEME,
  NEW_YEAR_SKYDECK_THEME,
  WISHING_POND_THEME,
  normalizeBuiltInSceneryId,
  resolveEventThemePreset,
} from "./presets";
export { STUDIO_DEFAULT_THEME } from "./studio-default";
export type {
  BuiltInSceneryId,
  DioramaStyle,
  EventThemeOverrides,
  ParticleBehavior,
  ThemePreset,
} from "./types";

import { resolveEventThemePreset } from "./presets";
import type { EventThemeOverrides, ThemePreset } from "./types";

/**
 * Resolves a built-in scenery preset by ID with optional token overrides from event config.
 * Maps legacy `"gabi-ng-parol"` to Christmas — Parol Plaza and falls back safely to Studio Classic.
 */
export function resolveThemePreset(
  presetId?: string | null,
  tokenOverrides?: EventThemeOverrides | null,
): ThemePreset {
  return resolveEventThemePreset(presetId, tokenOverrides);
}
