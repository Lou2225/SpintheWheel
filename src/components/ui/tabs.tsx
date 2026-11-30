"use client";

import { playUiTap } from "@/lib/audio/sound-effects";
import type { LucideIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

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
 * Reusable editorial Segmented Tabs switcher with badge counts, active accent pill,
 * and automatic edge fade cues when horizontally scrollable on small mobile viewports.
 */
export function SegmentedTabs<T extends string = string>({
  items,
  activeId,
  onChange,
  ariaLabel = "Filter tabs",
  className,
}: SegmentedTabsProps<T>) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [overflowState, setOverflowState] = useState({ left: false, right: false });

  const updateOverflow = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const left = el.scrollLeft > 4;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setOverflowState((prev) =>
      prev.left === left && prev.right === right ? prev : { left, right },
    );
  }, []);

  useEffect(() => {
    updateOverflow();
    const el = scrollRef.current;
    if (!el) return;
    const ro = new ResizeObserver(updateOverflow);
    ro.observe(el);
    return () => ro.disconnect();
  }, [updateOverflow]);

  return (
    <div
      className={[
        "relative inline-flex max-w-full overflow-hidden rounded-full border border-white/15 bg-black/35",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <div
        ref={scrollRef}
        role="tablist"
        aria-label={ariaLabel}
        onScroll={updateOverflow}
        className="flex w-full flex-nowrap items-center gap-1 overflow-x-auto p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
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
              className={`font-nav-manrope inline-flex h-[30px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-[11px] font-bold tracking-wide transition-all duration-150 focus-visible:ring-2 focus-visible:ring-[#fbcfe8] focus-visible:outline-none sm:px-3.5 sm:text-xs ${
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

      {overflowState.left && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-6 rounded-l-full bg-gradient-to-r from-[#06111c]/95 to-transparent"
        />
      )}
      {overflowState.right && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-7 rounded-r-full bg-gradient-to-l from-[#06111c]/95 to-transparent"
        />
      )}
    </div>
  );
}
