"use client";

import type { NavigationItem } from "@/components/ui/sculpted-sidebar";
import { playUiTap } from "@/lib/audio/sound-effects";
import { useReducedMotion } from "@/lib/perf/quality-tier";
import { motion } from "motion/react";

export interface FloatingBottomNavProps<T extends string = string> {
  items: readonly NavigationItem<T>[];
  activeId: T;
  onSelect: (id: T) => void;
}

/**
 * Reusable floating bottom navigation dock for mobile & tablet viewports (`lg:hidden`).
 * Features a smooth sideways-gliding Motion spring active pill (`#fbcfe8`).
 */
export function FloatingBottomNav<T extends string = string>({
  items,
  activeId,
  onSelect,
}: FloatingBottomNavProps<T>) {
  const reducedMotion = useReducedMotion();

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="fixed right-3 bottom-3 left-3 z-40 mx-auto max-w-lg rounded-full border border-white/20 bg-white/[0.08] p-1.5 text-white shadow-[0_8px_32px_rgba(0,0,0,0.25),inset_0_0_0_1px_rgba(255,255,255,0.1)] backdrop-blur-2xl lg:hidden"
    >
      <div
        className="grid gap-1"
        style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
      >
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = item.id === activeId;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                playUiTap();
                onSelect(item.id);
              }}
              aria-current={isActive ? "page" : undefined}
              className={`font-nav-manrope relative flex min-w-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-full px-1.5 py-2 text-center transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-[#fbcfe8] focus-visible:outline-none ${
                isActive
                  ? "font-bold text-[#011d17]"
                  : "text-white/75 hover:bg-white/10 hover:text-white"
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="floating-bottom-nav-active-pill"
                  transition={
                    reducedMotion
                      ? { duration: 0.01 }
                      : { type: "spring", stiffness: 460, damping: 34, mass: 0.7 }
                  }
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-full bg-[#fbcfe8] shadow-md"
                />
              )}

              <div className="relative z-10 flex items-center justify-center">
                <Icon
                  className={`h-4 w-4 shrink-0 transition-colors ${
                    isActive ? "text-[#011d17]" : "text-[#fbcfe8]"
                  }`}
                  aria-hidden="true"
                />
                {item.count !== undefined && (
                  <span
                    className={`-top-1.5 -right-3.5 absolute rounded-full px-1.5 py-0.2 font-mono-tech text-[9px] font-bold leading-tight transition-colors ${
                      isActive
                        ? "bg-[#011d17] text-[#fbcfe8]"
                        : "border border-white/20 bg-black/80 text-[#fbcfe8]"
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </div>

              <span className="relative z-10 w-full truncate text-[10px] font-bold tracking-tight">
                {item.shortLabel}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
