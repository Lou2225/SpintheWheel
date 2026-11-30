"use client";

import { Tooltip } from "@/components/ui/tooltip";
import { playUiTap } from "@/lib/audio/sound-effects";
import { useReducedMotion } from "@/lib/perf/quality-tier";
import { type LucideIcon, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { motion } from "motion/react";
import { type ReactNode, useEffect, useRef, useState } from "react";

export interface NavigationItem<T extends string = string> {
  id: T;
  label: string;
  shortLabel: string;
  moduleCode?: string;
  description?: string;
  icon: LucideIcon;
  count?: number;
}

export interface SculptedSidebarProps<T extends string = string> {
  items: readonly NavigationItem<T>[];
  activeId: T;
  onSelect: (id: T) => void;
  footer?: ReactNode;
  defaultCollapsed?: boolean;
}

/**
 * Vertically Centered, Single-Piece Combined Sculpted Sidebar (`hidden lg:flex`):
 * - Uses a single continuous cubic-bezier path (`M 0,0 C ... L ... C ... 0,H Z`) for both the frosted glass `clip-path`
 *   backdrop layer and the continuous SVG border stroke so the top curve, body, and bottom curve are 100% ONE unified shape.
 * - Includes unclipped right-side `<Tooltip side="right" />` popovers when collapsed.
 */
export function SculptedSidebar<T extends string = string>({
  items,
  activeId,
  onSelect,
  footer,
  defaultCollapsed = false,
}: SculptedSidebarProps<T>) {
  const reducedMotion = useReducedMotion();
  const [isCollapsed, setIsCollapsed] = useState(defaultCollapsed);
  const manualToggleRef = useRef(false);
  const railRef = useRef<HTMLDivElement | null>(null);
  const [dims, setDims] = useState<{ w: number; h: number }>({
    w: defaultCollapsed ? 78 : 220,
    h: 380,
  });

  // Auto-collapse to the sleek 78px icon rail on tablet landscape (1024px–1279px)
  // so main content gets +142px more room, while expanding automatically at xl (1280px+).
  useEffect(() => {
    const syncViewportCollapse = () => {
      if (manualToggleRef.current) return;
      const w = window.innerWidth;
      if (w >= 1024 && w < 1280) {
        setIsCollapsed(true);
      } else if (w >= 1280) {
        setIsCollapsed(defaultCollapsed);
      }
    };
    syncViewportCollapse();
    window.addEventListener("resize", syncViewportCollapse);
    return () => window.removeEventListener("resize", syncViewportCollapse);
  }, [defaultCollapsed]);

  useEffect(() => {
    const el = railRef.current;
    if (!el) {
      return;
    }
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setDims({ w: Math.round(rect.width), h: Math.round(rect.height) });
      }
    };
    updateSize();

    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const w = dims.w;
  const h = dims.h;
  const flare = 44;

  const closedShapePath = `M 0,0 C 0,22 ${w - 1},16 ${w - 1},${flare} L ${w - 1},${h - flare} C ${w - 1},${h - 16} 0,${h - 22} 0,${h} Z`;
  const outerBorderPath = `M 0,0.75 C 0,22 ${w - 1},16 ${w - 1},${flare} L ${w - 1},${h - flare} C ${w - 1},${h - 16} 0,${h - 22} 0,${h - 0.75}`;

  return (
    <aside
      aria-label="Primary workspace navigation"
      className={`relative z-30 my-auto hidden shrink-0 flex-col justify-center select-none lg:flex transition-[width] duration-300 ease-out ${
        isCollapsed ? "w-[78px]" : "w-[220px]"
      }`}
    >
      <div
        ref={railRef}
        className="relative flex h-fit w-full flex-col px-2.5 pt-11 pb-11 text-white"
      >
        {/* Single-Piece Clipped Frosted Glass Backdrop + Continuous SVG Bezier Stroke */}
        <div
          style={{
            clipPath: `path('${closedShapePath}')`,
          }}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-black/45 shadow-[0_12px_40px_rgba(0,0,0,0.35)] backdrop-blur-2xl"
        >
          <svg
            viewBox={`0 0 ${w} ${h}`}
            preserveAspectRatio="none"
            aria-hidden="true"
            className="h-full w-full"
          >
            <defs>
              <linearGradient id="sculpted-rail-fill" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="rgba(255, 255, 255, 0.14)" />
                <stop offset="50%" stopColor="rgba(255, 255, 255, 0.06)" />
                <stop offset="100%" stopColor="rgba(0, 0, 0, 0.35)" />
              </linearGradient>
              <linearGradient id="sculpted-rail-stroke" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="rgba(255, 255, 255, 0.15)" />
                <stop offset="20%" stopColor="rgba(251, 207, 232, 0.55)" />
                <stop offset="80%" stopColor="rgba(251, 207, 232, 0.55)" />
                <stop offset="100%" stopColor="rgba(255, 255, 255, 0.15)" />
              </linearGradient>
            </defs>

            <path d={closedShapePath} fill="url(#sculpted-rail-fill)" />
            <path
              d={outerBorderPath}
              fill="none"
              stroke="url(#sculpted-rail-stroke)"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
        </div>

        {/* Subtle Top Center Pill Indicator */}
        <div className="relative z-10 mb-3 flex justify-center" aria-hidden="true">
          <span className="h-1 w-6 rounded-full bg-white/30" />
        </div>

        {/* Concise Navigation Items with Collapsed Right-Side Tooltips */}
        <nav
          aria-label="Workspace modules"
          className="relative z-10 flex flex-col items-center gap-1.5"
        >
          {items.map((item) => {
            const Icon = item.icon;
            const isActive = item.id === activeId;

            return (
              <Tooltip
                key={item.id}
                side="right"
                disabled={!isCollapsed}
                className={isCollapsed ? "" : "w-full"}
                content={
                  <div>
                    <p className="font-bold text-[#fbcfe8]">
                      {item.label}
                      {item.count !== undefined ? ` (${item.count})` : ""}
                    </p>
                    {item.description && (
                      <p className="mt-0.5 text-[10px] text-white/75">{item.description}</p>
                    )}
                  </div>
                }
              >
                <button
                  type="button"
                  onClick={() => {
                    playUiTap();
                    onSelect(item.id);
                  }}
                  aria-current={isActive ? "page" : undefined}
                  className={`font-nav-manrope group relative flex cursor-pointer items-center transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-[#fbcfe8] focus-visible:outline-none ${
                    isCollapsed
                      ? "h-11 w-11 justify-center rounded-full"
                      : "w-full justify-between gap-2 rounded-full px-3.5 py-2.5 text-left"
                  } ${
                    isActive
                      ? "font-bold text-[#011d17]"
                      : "font-medium text-white/75 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="sculpted-sidebar-active-pill"
                      transition={
                        reducedMotion
                          ? { duration: 0.01 }
                          : { type: "spring", stiffness: 460, damping: 34, mass: 0.7 }
                      }
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 rounded-full bg-[#fbcfe8] shadow-[0_8px_22px_rgba(251,207,232,0.28)]"
                    />
                  )}

                  <div className="relative z-10 flex min-w-0 items-center gap-2.5">
                    <Icon
                      className={`h-[18px] w-[18px] shrink-0 transition-transform duration-150 group-hover:scale-105 ${
                        isActive ? "text-[#011d17]" : "text-[#fbcfe8]"
                      }`}
                      aria-hidden="true"
                    />

                    {!isCollapsed && (
                      <span className="truncate text-[13px] tracking-tight">{item.label}</span>
                    )}

                    {/* Collapsed Floating Corner Counter Badge */}
                    {isCollapsed && item.count !== undefined && (
                      <span className="-top-2 -right-2.5 absolute flex h-4.5 min-w-4.5 items-center justify-center rounded-full border border-white/25 bg-black/85 px-1 font-mono-tech text-[10px] font-bold text-[#fbcfe8] shadow-md">
                        {item.count}
                      </span>
                    )}
                  </div>

                  {/* Expanded Right-Aligned Counter Badge */}
                  {!isCollapsed && item.count !== undefined && (
                    <span
                      className={`relative z-10 flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 font-mono-tech text-[10px] font-bold transition-colors ${
                        isActive
                          ? "bg-[#011d17] text-[#fbcfe8]"
                          : "border border-white/15 bg-black/45 text-[#fbcfe8]"
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              </Tooltip>
            );
          })}
        </nav>

        {/* Optional Compact Footer Widget inside the Sculpted Rail */}
        {!isCollapsed && footer && (
          <div className="relative z-10 mt-3 rounded-2xl border border-white/15 bg-black/35 p-3">
            {footer}
          </div>
        )}

        {/* Collapse / Expand Rail Button with Tooltip */}
        <div className="relative z-10 mt-2.5 flex justify-center border-t border-white/12 pt-2">
          <Tooltip
            side="right"
            disabled={!isCollapsed}
            className={isCollapsed ? "" : "w-full"}
            content={<span className="font-bold text-[#fbcfe8]">Expand Sidebar Rail</span>}
          >
            <button
              type="button"
              onClick={() => {
                playUiTap();
                manualToggleRef.current = true;
                setIsCollapsed((prev) => !prev);
              }}
              aria-label={isCollapsed ? "Expand navigation rail" : "Collapse navigation rail"}
              className={`font-nav-manrope flex cursor-pointer items-center rounded-full text-white/75 transition-colors hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-[#fbcfe8] focus-visible:outline-none ${
                isCollapsed ? "h-11 w-11 justify-center" : "w-full gap-2.5 px-3.5 py-2"
              }`}
            >
              {isCollapsed ? (
                <PanelLeftOpen className="h-[18px] w-[18px] shrink-0 text-[#fbcfe8]" />
              ) : (
                <>
                  <PanelLeftClose className="h-[18px] w-[18px] shrink-0 text-[#fbcfe8]" />
                  <span className="font-mono-tech text-[11px] font-bold tracking-wider uppercase">
                    Collapse Rail
                  </span>
                </>
              )}
            </button>
          </Tooltip>
        </div>
      </div>
    </aside>
  );
}
