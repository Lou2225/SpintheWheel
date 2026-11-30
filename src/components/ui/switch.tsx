"use client";

import { playUiTap } from "@/lib/audio/sound-effects";
import { cn } from "@/lib/utils";
import type { LucideIcon } from "lucide-react";

export interface SwitchProps {
  checked: boolean;
  onChange: (nextChecked: boolean) => void;
  ariaLabel: string;
  disabled?: boolean;
  size?: "sm" | "md" | "control";
}

/**
 * Reusable accessible toggle `<Switch />` (`role="switch"`) with smooth thumb transition.
 */
export function Switch({
  checked,
  onChange,
  ariaLabel,
  disabled = false,
  size = "md",
}: SwitchProps) {
  const trackSize = size === "control" ? "h-9 w-16" : size === "sm" ? "h-5 w-9" : "h-6 w-11";
  const thumbSize = size === "control" ? "h-7 w-7" : size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4";
  // Exact pixel symmetry accounting for the 1px track border:
  // sm: inner 34x18, thumb 14 => 2px inset (2px vs 18px)
  // md: inner 42x22, thumb 16 => 3px inset (3px vs 23px)
  // control: inner 62x34, thumb 28 => 3px inset (3px vs 31px)
  const thumbTranslate =
    size === "control"
      ? checked
        ? "translate-x-[31px]"
        : "translate-x-[3px]"
      : size === "sm"
        ? checked
          ? "translate-x-[18px]"
          : "translate-x-[2px]"
        : checked
          ? "translate-x-[23px]"
          : "translate-x-[3px]";

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => {
        playUiTap();
        onChange(!checked);
      }}
      className={cn(
        "relative inline-flex shrink-0 cursor-pointer items-center rounded-full border transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-[#fbcfe8] focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50",
        trackSize,
        checked
          ? "border-[#fbcfe8]/70 bg-[#fbcfe8]"
          : "border-white/25 bg-black/50 hover:border-white/40",
      )}
    >
      <span
        className={cn(
          "pointer-events-none inline-block rounded-full transition-transform duration-200 shadow-sm",
          thumbSize,
          thumbTranslate,
          checked ? "bg-[#011d17]" : "bg-white/85",
        )}
      />
    </button>
  );
}

export interface SwitchRowProps {
  title: string;
  description?: string;
  icon?: LucideIcon;
  checked: boolean;
  onChange: (nextChecked: boolean) => void;
  disabled?: boolean;
  className?: string;
}

/**
 * Reusable Switch Row container pairing a label, description, and optional icon with `<Switch />`.
 */
export function SwitchRow({
  title,
  description,
  icon: Icon,
  checked,
  onChange,
  disabled = false,
  className,
}: SwitchRowProps) {
  return (
    <div
      className={cn(
        "flex items-center justify-between gap-3 rounded-2xl border border-white/12 bg-black/35 px-3.5 py-3 transition-colors hover:border-white/25",
        className,
      )}
    >
      <div className="flex min-w-0 items-start gap-2.5">
        {Icon && <Icon className="mt-0.5 h-4 w-4 shrink-0 text-[#fbcfe8]" aria-hidden="true" />}
        <div className="min-w-0 space-y-0.5">
          <p className="font-nav-manrope text-xs font-bold text-white">{title}</p>
          {description && <p className="text-[11px] leading-snug text-white/65">{description}</p>}
        </div>
      </div>
      <Switch checked={checked} onChange={onChange} ariaLabel={title} disabled={disabled} />
    </div>
  );
}
