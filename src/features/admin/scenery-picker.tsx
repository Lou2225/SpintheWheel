"use client";

import { BUILT_IN_SCENERY_PRESETS, type BuiltInSceneryId, type ThemePreset } from "@/themes";
import { Check, Droplets, ExternalLink, Flame, Gift, Sparkles, Trees, Wand2 } from "lucide-react";
import Image from "next/image";

interface SceneryPickerProps {
  value: BuiltInSceneryId;
  onChange: (nextId: BuiltInSceneryId) => void;
}

function SceneryIcon({ id }: { id: BuiltInSceneryId }) {
  switch (id) {
    case "christmas":
      return <Trees className="h-4 w-4" />;
    case "new-year":
      return <Sparkles className="h-4 w-4" />;
    case "birthday":
      return <Gift className="h-4 w-4" />;
    case "halloween":
      return <Flame className="h-4 w-4" />;
    case "wishing-pond":
      return <Droplets className="h-4 w-4" />;
    default:
      return <Wand2 className="h-4 w-4" />;
  }
}

function SceneryPreviewCard({
  preset,
  selected,
  onSelect,
}: {
  preset: ThemePreset;
  selected: boolean;
  onSelect: () => void;
}) {
  const { scenery, wheelMaterials } = preset;
  const gradientBg = `radial-gradient(circle at 32% 28%, ${scenery.skyInnerHex} 0%, ${scenery.skyMidHex} 52%, ${scenery.skyOuterHex} 100%)`;

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={`group relative flex flex-col overflow-hidden rounded-[20px] border text-left transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5B84B] ${
        selected
          ? "border-[#E5B84B]/80 bg-white/[0.06] shadow-[0_0_24px_rgba(229,184,75,0.18)]"
          : "border-white/10 bg-white/[0.025] hover:border-white/25 hover:bg-white/[0.045]"
      }`}
    >
      {/* Detailed Scenery Artwork Preview (or Dynamic Sky Gradient for Studio Classic) */}
      <div
        className="relative flex h-28 w-full items-end justify-between overflow-hidden p-3"
        style={{ background: gradientBg }}
      >
        {scenery.backdropImage ? (
          <>
            <Image
              src={scenery.backdropImage}
              alt={preset.displayName}
              fill
              sizes="(max-width: 768px) 100vw, 320px"
              className="object-cover object-left transition-transform duration-500 group-hover:scale-105"
            />
            <div
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-black/15"
              aria-hidden="true"
            />
          </>
        ) : (
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background: `radial-gradient(circle at 30% 50%, ${scenery.spotlightHex}38 0%, transparent 65%)`,
            }}
          />
        )}

        {/* Architecture Badge + Stylized Icon */}
        <div className="relative z-10 flex items-center gap-2.5">
          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 shadow-lg backdrop-blur-sm transition-transform duration-300 group-hover:scale-105"
            style={{
              borderColor: wheelMaterials.bezelHex,
              backgroundColor: `${wheelMaterials.backingPlateHex}CC`,
              color: scenery.spotlightHex,
              boxShadow: `0 0 18px ${scenery.spotlightHex}40`,
            }}
          >
            <SceneryIcon id={preset.id} />
          </div>
          <span className="inline-flex items-center rounded-full border border-white/25 bg-black/50 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white backdrop-blur-md">
            {scenery.architectureLabel}
          </span>
        </div>

        {/* Selected Checkmark Pill */}
        {selected && (
          <span className="relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#E5B84B] text-[#0A0E17] shadow-md">
            <Check className="h-3.5 w-3.5 stroke-[3]" />
          </span>
        )}
      </div>

      {/* Metadata & Palette Footer */}
      <div className="flex flex-1 flex-col justify-between gap-2 p-3.5">
        <div>
          <p className="text-sm font-bold text-white">{preset.displayName}</p>
          <p className="mt-0.5 text-xs leading-relaxed text-slate-400">{scenery.tagline}</p>
        </div>

        <div className="flex items-center justify-between pt-1">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            {[scenery.skyInnerHex, scenery.spotlightHex, wheelMaterials.bezelHex].map(
              (hex, idx) => (
                <span
                  key={`${preset.id}-swatch-${idx}`}
                  className="h-3 w-3 rounded-full border border-white/25"
                  style={{ backgroundColor: hex }}
                />
              ),
            )}
          </div>
          <span className="font-mono-tech text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            {scenery.dynamicTimeOfDay ? "Live Clock" : "3D Diorama"}
          </span>
        </div>
      </div>
    </button>
  );
}

/**
 * Visual grid selector for built-in Clash-of-Clans-style 3D Guest Stage Sceneries.
 * Uses pure CSS gradient + silhouette previews (zero extra WebGL `<Canvas>` instances)
 * and includes a one-click link to preview the selected 3D diorama live on `/`.
 */
export function SceneryPicker({ value, onChange }: SceneryPickerProps) {
  return (
    <div className="space-y-3 rounded-[22px] border border-white/10 bg-white/[0.02] p-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-bold text-white">Guest Stage 3D Scenery</p>
          <p className="text-xs text-slate-400">
            Changes the 3D architectural surroundings, lighting, sky palette, and particle
            atmosphere around the floating prize wheel.
          </p>
        </div>
        <a
          href={`/?previewScenery=${encodeURIComponent(value)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex shrink-0 items-center justify-center gap-1.5 self-start rounded-full border border-[#E5B84B]/35 bg-[#E5B84B]/10 px-3 py-1.5 text-xs font-semibold text-[#FDE68A] transition hover:bg-[#E5B84B]/20 sm:self-center"
        >
          <span>Preview Live 3D Stage</span>
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </div>

      <div className="grid grid-cols-1 gap-3 @md:grid-cols-2 @3xl:grid-cols-3">
        {BUILT_IN_SCENERY_PRESETS.map((preset) => (
          <SceneryPreviewCard
            key={preset.id}
            preset={preset}
            selected={value === preset.id}
            onSelect={() => onChange(preset.id)}
          />
        ))}
      </div>
    </div>
  );
}
