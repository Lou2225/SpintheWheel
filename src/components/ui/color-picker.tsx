"use client";

import { playUiTap } from "@/lib/audio/sound-effects";
import { X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

/** Clamp a number between min and max. */
function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Check whether a string is a valid 3- or 6-character hex color. */
function isValidHex(hex: string): boolean {
  const cleaned = hex.replace(/^#/, "");
  return /^[0-9a-fA-F]{3}$/.test(cleaned) || /^[0-9a-fA-F]{6}$/.test(cleaned);
}

/** Parse a valid hex color string (3 or 6 chars, with or without #) into [r, g, b]. */
function hexToRgb(hex: string): [number, number, number] {
  let cleaned = hex.replace(/^#/, "");
  if (cleaned.length === 3) {
    cleaned = cleaned
      .split("")
      .map((c) => c + c)
      .join("");
  }
  if (!/^[0-9a-fA-F]{6}$/.test(cleaned)) return [229, 184, 75];
  const num = Number.parseInt(cleaned, 16);
  return [(num >> 16) & 0xff, (num >> 8) & 0xff, num & 0xff];
}

/** Convert [r, g, b] to a 6-char hex string with leading #. */
function rgbToHex(r: number, g: number, b: number): string {
  return `#${[r, g, b]
    .map((c) => clamp(Math.round(c), 0, 255).toString(16).padStart(2, "0"))
    .join("")}`;
}

/** A curated palette of wedge-friendly colors for quick selection. */
const PRESET_COLORS = [
  "#E5B84B",
  "#F59E0B",
  "#EF4444",
  "#EC4899",
  "#D946EF",
  "#8B5CF6",
  "#6366F1",
  "#3B82F6",
  "#0EA5E9",
  "#14B8A6",
  "#10B981",
  "#22C55E",
  "#84CC16",
  "#64748B",
  "#1E293B",
  "#FFFFFF",
] as const;

const POPOVER_WIDTH = 264;
const POPOVER_EST_HEIGHT = 296;

interface PopoverCoords {
  top?: number;
  bottom?: number;
  left: number;
  surfaceBg: string;
}

export interface ColorPickerProps {
  /** Current hex color value (e.g. "#E5B84B"). */
  value: string;
  /** Called when the user picks a new color. */
  onChange: (hex: string) => void;
  /** Accessible label for the trigger swatch. */
  ariaLabel?: string;
}

/**
 * Custom 3D Wedge & Plaque Color Picker dropdown:
 * - Clickable swatch trigger rendered inline
 * - Portal-mounted floating popover (`createPortal`) so it never clips inside ScrollAreas
 * - 16-color preset palette grid, 3 live RGB sliders + numeric inputs, hex input, and New vs Original swatch
 */
export function ColorPicker({ value, onChange, ariaLabel = "Segment color" }: ColorPickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [localHex, setLocalHex] = useState(value);
  const [initialHex, setInitialHex] = useState(value);
  const [coords, setCoords] = useState<PopoverCoords | null>(null);
  const popoverRef = useRef<HTMLDialogElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    setLocalHex(value);
  }, [value]);

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const openAbove = spaceBelow < POPOVER_EST_HEIGHT + 16 && rect.top > POPOVER_EST_HEIGHT + 16;
    const left = clamp(rect.left, 12, Math.max(12, window.innerWidth - POPOVER_WIDTH - 12));
    const surfaceBg =
      getComputedStyle(trigger).getPropertyValue("--cms-popover-bg").trim() ||
      "rgba(4, 30, 25, 0.96)";

    setCoords({
      top: openAbove ? undefined : rect.bottom + 8,
      bottom: openAbove ? window.innerHeight - rect.top + 8 : undefined,
      left,
      surfaceBg,
    });
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    updatePosition();

    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        popoverRef.current &&
        !popoverRef.current.contains(target) &&
        triggerRef.current &&
        !triggerRef.current.contains(target)
      ) {
        setIsOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };
    const handleReposition = () => updatePosition();

    window.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleKey);
    window.addEventListener("resize", handleReposition);
    window.addEventListener("scroll", handleReposition, true);
    return () => {
      window.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleKey);
      window.removeEventListener("resize", handleReposition);
      window.removeEventListener("scroll", handleReposition, true);
    };
  }, [isOpen, updatePosition]);

  const effectiveValidHex = isValidHex(localHex) ? localHex : value;
  const [r, g, b] = hexToRgb(effectiveValidHex);

  const commitColor = useCallback(
    (hex: string) => {
      const normalized = hex.startsWith("#") ? hex : `#${hex}`;
      setLocalHex(normalized);
      onChange(normalized);
    },
    [onChange],
  );

  const updateChannel = useCallback(
    (channel: "r" | "g" | "b", rawNum: number) => {
      const safeNum = Number.isFinite(rawNum) ? rawNum : 0;
      const clamped = clamp(Math.round(safeNum), 0, 255);
      const [cr, cg, cb] = hexToRgb(effectiveValidHex);
      const nextHex = rgbToHex(
        channel === "r" ? clamped : cr,
        channel === "g" ? clamped : cg,
        channel === "b" ? clamped : cb,
      );
      commitColor(nextHex);
    },
    [effectiveValidHex, commitColor],
  );

  const handleHexInput = useCallback(
    (raw: string) => {
      const cleaned = raw.replace(/[^0-9a-fA-F#]/g, "");
      setLocalHex(cleaned);
      if (isValidHex(cleaned)) {
        const [pr, pg, pb] = hexToRgb(cleaned);
        commitColor(rgbToHex(pr, pg, pb));
      }
    },
    [commitColor],
  );

  const channels: { key: "r" | "g" | "b"; label: string; val: number; trackGradient: string }[] = [
    {
      key: "r",
      label: "R",
      val: r,
      trackGradient: `linear-gradient(to right, ${rgbToHex(0, g, b)}, ${rgbToHex(255, g, b)})`,
    },
    {
      key: "g",
      label: "G",
      val: g,
      trackGradient: `linear-gradient(to right, ${rgbToHex(r, 0, b)}, ${rgbToHex(r, 255, b)})`,
    },
    {
      key: "b",
      label: "B",
      val: b,
      trackGradient: `linear-gradient(to right, ${rgbToHex(r, g, 0)}, ${rgbToHex(r, g, 255)})`,
    },
  ];

  const popoverContent =
    isOpen && coords ? (
      <dialog
        ref={popoverRef}
        open
        aria-label="3D wedge & plaque RGB color picker"
        style={{
          backgroundColor: coords.surfaceBg,
          top: coords.top,
          bottom: coords.bottom,
          left: coords.left,
          width: POPOVER_WIDTH,
        }}
        className="fixed z-50 m-0 rounded-2xl border border-white/20 p-3.5 text-white shadow-[0_20px_60px_rgba(0,0,0,0.72)] backdrop-blur-2xl"
      >
        {/* Header */}
        <div className="mb-2.5 flex items-center justify-between">
          <p className="font-mono-tech text-[10px] font-bold tracking-widest text-[#fbcfe8] uppercase">
            Wedge & Plaque Color
          </p>
          <button
            type="button"
            aria-label="Close color picker"
            onClick={() => setIsOpen(false)}
            className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-white/[0.06] text-white/70 transition-colors hover:border-white/30 hover:text-white"
          >
            <X className="h-3 w-3" />
          </button>
        </div>

        {/* Preset palette grid */}
        <div className="mb-3 grid grid-cols-8 gap-1.5">
          {PRESET_COLORS.map((preset) => (
            <button
              key={preset}
              type="button"
              aria-label={`Select color ${preset}`}
              onClick={() => {
                playUiTap();
                commitColor(preset);
              }}
              className={`h-6 w-6 cursor-pointer rounded-lg border transition-transform hover:scale-110 ${
                effectiveValidHex.toUpperCase() === preset.toUpperCase()
                  ? "border-white ring-2 ring-[#fbcfe8]/70"
                  : "border-white/20 hover:border-white/50"
              }`}
              style={{ backgroundColor: preset }}
            />
          ))}
        </div>

        {/* RGB sliders */}
        <div className="space-y-2">
          {channels.map(({ key, label, val, trackGradient }) => (
            <div key={key} className="flex items-center gap-2">
              <span className="w-3 font-mono-tech text-[10px] font-bold text-white/65">
                {label}
              </span>
              <div className="relative flex h-5 flex-1 items-center">
                <div
                  className="pointer-events-none absolute top-1/2 right-0 left-0 h-1.5 -translate-y-1/2 rounded-full"
                  style={{ background: trackGradient }}
                />
                <input
                  type="range"
                  min={0}
                  max={255}
                  value={val}
                  aria-label={`${label} channel`}
                  onChange={(e) => updateChannel(key, Number(e.target.value))}
                  className="color-slider relative z-10 block h-5 w-full cursor-pointer appearance-none bg-transparent"
                />
              </div>
              <input
                type="number"
                min={0}
                max={255}
                value={val}
                aria-label={`${label} value`}
                onChange={(e) => updateChannel(key, Number(e.target.value))}
                className="h-6 w-11 rounded-md border border-white/15 bg-black/50 px-1 text-center font-mono-tech text-[11px] font-bold text-white focus:border-[#fbcfe8] focus:outline-none"
              />
            </div>
          ))}
        </div>

        {/* Hex input + live vs original swatch (click Original to revert) */}
        <div className="mt-3 flex items-center gap-2.5">
          <div className="flex flex-1 items-center gap-1.5 rounded-xl border border-white/15 bg-black/50 px-2.5 py-1.5">
            <span className="font-mono-tech text-[11px] text-white/50">#</span>
            <input
              type="text"
              maxLength={7}
              value={localHex.replace(/^#/, "")}
              aria-label="Hex color value"
              onChange={(e) => handleHexInput(e.target.value)}
              className="w-full bg-transparent font-mono-tech text-xs font-bold tracking-wider text-white uppercase focus:outline-none"
            />
          </div>

          <div className="flex shrink-0 items-center overflow-hidden rounded-xl border border-white/25">
            <div
              className="h-7 w-7"
              style={{ backgroundColor: effectiveValidHex }}
              title={`Current: ${effectiveValidHex.toUpperCase()}`}
            />
            <button
              type="button"
              onClick={() => {
                playUiTap();
                commitColor(initialHex);
              }}
              aria-label={`Revert to original color ${initialHex}`}
              title={`Revert to original: ${initialHex.toUpperCase()}`}
              className="h-7 w-7 cursor-pointer border-l border-white/15 transition-opacity hover:opacity-85"
              style={{ backgroundColor: initialHex }}
            />
          </div>
        </div>
      </dialog>
    ) : null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={ariaLabel}
        aria-expanded={isOpen}
        onClick={() => {
          playUiTap();
          if (!isOpen) {
            setInitialHex(value);
          }
          setIsOpen((prev) => !prev);
        }}
        className="group flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-white/25 transition-transform hover:scale-105 hover:border-white/55 focus-visible:ring-2 focus-visible:ring-[#fbcfe8] focus-visible:outline-none"
        style={{ backgroundColor: value }}
      >
        <span className="sr-only">{ariaLabel}</span>
      </button>

      {typeof document !== "undefined" && popoverContent
        ? createPortal(popoverContent, document.body)
        : null}
    </>
  );
}
