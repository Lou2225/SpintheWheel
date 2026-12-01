import {
  builtInSceneryIdSchema,
  normalizeThemePresetId,
  parseThemeOverrides,
} from "@/lib/validation/event-config";
import {
  BUILT_IN_SCENERY_PRESETS,
  CHRISTMAS_PAROL_THEME,
  STUDIO_DEFAULT_THEME,
  resolveEventThemePreset,
} from "@/themes";
import { describe, expect, it } from "vitest";

describe("Built-in 3D Guest Stage Sceneries", () => {
  it("exposes all 6 curated built-in 3D diorama presets with distinct architectures", () => {
    expect(BUILT_IN_SCENERY_PRESETS).toHaveLength(6);

    const ids = BUILT_IN_SCENERY_PRESETS.map((p) => p.id);
    expect(ids).toEqual([
      "studio-default",
      "christmas",
      "new-year",
      "birthday",
      "halloween",
      "wishing-pond",
    ]);

    const dioramas = new Set(BUILT_IN_SCENERY_PRESETS.map((p) => p.scenery.diorama));
    expect(dioramas.size).toBe(6);

    const behaviors = new Set(BUILT_IN_SCENERY_PRESETS.map((p) => p.scenery.particleBehavior));
    expect(behaviors.size).toBe(6);
  });

  it("maps legacy 'gabi-ng-parol' theme_preset cleanly to Christmas — Parol Plaza", () => {
    expect(normalizeThemePresetId("gabi-ng-parol")).toBe("christmas");
    expect(resolveEventThemePreset("gabi-ng-parol").id).toBe(CHRISTMAS_PAROL_THEME.id);
    expect(resolveEventThemePreset("gabi-ng-parol").scenery.diorama).toBe("christmas");
  });

  it("falls back safely to Studio Classic for null, empty, or unknown scenery IDs", () => {
    expect(normalizeThemePresetId(null)).toBe("studio-default");
    expect(normalizeThemePresetId("")).toBe("studio-default");
    expect(normalizeThemePresetId("unknown-custom-theme")).toBe("studio-default");
    expect(resolveEventThemePreset("non-existent").id).toBe(STUDIO_DEFAULT_THEME.id);
  });

  it("strictly validates built-in scenery IDs via Zod schema", () => {
    expect(builtInSceneryIdSchema.safeParse("wishing-pond").success).toBe(true);
    expect(builtInSceneryIdSchema.safeParse("halloween").success).toBe(true);
    expect(builtInSceneryIdSchema.safeParse("custom-injected").success).toBe(false);
    expect(builtInSceneryIdSchema.safeParse("<script>").success).toBe(false);
  });

  it("safely parses theme_overrides JSONB and strips invalid hex colors", () => {
    expect(parseThemeOverrides({ accentGold: "#F5B841" })).toEqual({ accentGold: "#F5B841" });
    expect(parseThemeOverrides({ accentGold: "not-a-hex" })).toEqual({});
    expect(parseThemeOverrides(null)).toEqual({});
  });

  it("configures high-detail WebP backdrop artwork and pedestal focus for all 5 themed sceneries", () => {
    const themed = BUILT_IN_SCENERY_PRESETS.filter((p) => p.id !== "studio-default");
    expect(themed).toHaveLength(5);
    for (const preset of themed) {
      expect(preset.scenery.backdropImage).toBe(`/sceneries/${preset.id}.webp`);
      expect(preset.scenery.pedestalFocusX).toBeGreaterThan(0.2);
      expect(preset.scenery.pedestalFocusX).toBeLessThan(0.5);
      expect(preset.scenery.pedestalFocusY).toBeGreaterThan(0.15);
      expect(preset.scenery.pedestalFocusY).toBeLessThan(0.5);
    }
    expect(STUDIO_DEFAULT_THEME.scenery.backdropImage).toBeUndefined();
  });
});
