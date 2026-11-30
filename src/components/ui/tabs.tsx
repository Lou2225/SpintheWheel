"use client";

import { playUiTap } from "@/lib/audio/sound-effects";
import type { LucideIcon } from "lucide-react";

export interface SegmentedTabItem<T extends string = string> {
  id: T;
  label: string;
  icon?: LucideIcon;
  count?: number;
}

export interface SegmentedTabsProps<T extends string = string> {
  items: readonly SegmentedTabItem<T>[];
  activeId: T;
  onChange: (id: T) => void;
  ariaLabel?: string;
  className?: string;
}

/**
 * Reusable editorial Segmented Tabs switcher with badge counts and active accent pill.
 */
export function SegmentedTabs<T extends string = string>({
  items,
  activeId,
  onChange,
  ariaLabel = "Filter tabs",
  className,
}: SegmentedTabsProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={[
        "inline-flex max-w-full flex-nowrap items-center gap-1 overflow-x-auto rounded-full border border-white/15 bg-black/35 p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {items.map((item) => {
        const Icon = item.icon;
        const isActive = item.id === activeId;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => {
              playUiTap();
              onChange(item.id);
            }}
            className={`font-nav-manrope inline-flex h-[30px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-bold tracking-wide transition-all duration-150 focus-visible:ring-2 focus-visible:ring-[#fbcfe8] focus-visible:outline-none sm:px-3.5 ${
              isActive
                ? "bg-[#fbcfe8] text-[#011d17] shadow-xs"
                : "text-white/75 hover:bg-white/10 hover:text-white"
            }`}
          >
            {Icon && <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
            <span>{item.label}</span>
            {item.count !== undefined && (
              <span
                className={`rounded-full px-1.5 py-0.2 font-mono-tech text-[10px] font-bold ${
                  isActive ? "bg-[#011d17] text-[#fbcfe8]" : "bg-white/12 text-[#fbcfe8]"
                }`}
              >
                {item.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
