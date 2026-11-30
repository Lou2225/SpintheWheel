"use client";

import { DropdownMenu, type DropdownMenuItem } from "@/components/ui/dropdown";
import { Tooltip } from "@/components/ui/tooltip";
import { playUiTap } from "@/lib/audio/sound-effects";
import { Bell, ChevronDown, Clock, Compass, Lock, Search, Settings, Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export interface WorkspaceTopBarProps {
  brandTitle?: string;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  searchPlaceholder?: string;
  notificationCount?: number;
  onNotificationClick?: () => void;
  onOpenSettings?: () => void;
  organizerName?: string;
  onLockSession?: () => void;
}

/**
 * Clean, Non-Redundant Frosted Glass Top Bar (`prompt.md` `.header` + `.nav.glass`):
 * - Left: `Galada` cursive logo (`Spin the Wheel`) + frosted glass `CTRL K` global search pill
 * - Right: Live Real-Time Clock pill with pulsing emerald `LIVE` dot, Notification bell, and reusable `<DropdownMenu />` Organizer Profile menu
 */
export function WorkspaceTopBar({
  brandTitle = "Spin the Wheel",
  searchQuery,
  onSearchChange,
  searchPlaceholder = "Search participants, invites, prizes...",
  notificationCount = 0,
  onNotificationClick,
  onOpenSettings,
  organizerName = "LouValdellon",
  onLockSession,
}: WorkspaceTopBarProps) {
  const [clockText, setClockText] = useState("SUN, NOV 29 · 8:30:00 PM");
  const [isCompactViewport, setIsCompactViewport] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const syncCompact = () => setIsCompactViewport(window.innerWidth < 640);
    syncCompact();
    window.addEventListener("resize", syncCompact);

    const updateClock = () => {
      const now = new Date();
      const dayPart = now
        .toLocaleDateString("en-US", {
          weekday: "short",
          month: "short",
          day: "numeric",
        })
        .toUpperCase();
      const timePart = now
        .toLocaleTimeString("en-US", {
          hour: "numeric",
          minute: "2-digit",
          second: "2-digit",
          hour12: true,
        })
        .toUpperCase();
      setClockText(`${dayPart}  ·  ${timePart}`);
    };

    updateClock();
    const timer = window.setInterval(updateClock, 1000);

    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("resize", syncCompact);
      window.clearInterval(timer);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const profileMenuItems: DropdownMenuItem[] = [
    {
      id: "guest-stage",
      label: "Open 3D Guest Stage",
      icon: Compass,
      href: "/",
    },
    ...(onOpenSettings
      ? [
          {
            id: "settings",
            label: "System Settings",
            icon: Settings,
            onSelect: onOpenSettings,
          },
        ]
      : []),
    ...(onLockSession
      ? [
          {
            id: "lock",
            label: "Lock Admin Session",
            icon: Lock,
            tone: "accent" as const,
            dividerBefore: true,
            onSelect: onLockSession,
          },
        ]
      : []),
  ];

  const glassPillClass =
    "border border-white/18 bg-white/[0.08] shadow-[0_6px_20px_rgba(0,0,0,0.16)]";

  return (
    <header
      style={{ backgroundColor: "var(--cms-popover-bg)" }}
      className="sticky top-0 z-30 flex h-14 w-full shrink-0 items-center justify-between gap-2 border-b border-white/15 px-3 sm:h-16 sm:gap-3 sm:px-6 lg:px-7"
    >
      {/* LEFT: prompt.md Galada Cursive Brand Logo + Frosted Glass Search Pill */}
      <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-4">
        <div className="flex shrink-0 items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-full border border-white/25 bg-white/10 text-[#fbcfe8]">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="font-heading-galada hidden pt-1 text-2xl tracking-normal text-white md:inline-block">
            {brandTitle}
          </span>
        </div>

        {/* Global Search Pill Input with CTRL K badge */}
        <div className="relative min-w-0 max-w-md flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-3.5 w-3.5 -translate-y-1/2 text-white/60 sm:left-4" />
          <input
            ref={searchInputRef}
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={isCompactViewport ? "Search…" : searchPlaceholder}
            aria-label="Global workspace search"
            className={`font-nav-manrope h-9 w-full rounded-full pr-3 pl-9 text-xs font-medium text-white placeholder:text-white/55 transition-colors focus:border-[#fbcfe8] focus:outline-none sm:h-10 sm:pr-16 sm:pl-10 ${glassPillClass}`}
          />
          <kbd className="pointer-events-none absolute top-1/2 right-3 hidden -translate-y-1/2 rounded-full border border-white/15 bg-black/45 px-2 py-0.5 font-mono-tech text-[10px] font-semibold text-white/75 sm:inline-block">
            CTRL K
          </kbd>
        </div>
      </div>

      {/* RIGHT: Real-Time Clock Pill + Notification Bell + Reusable <DropdownMenu /> Profile */}
      <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
        <Tooltip
          side="bottom"
          content="Real-time studio telemetry sync is active (live auto-updates every few seconds)"
        >
          <div
            className={`hidden h-9 items-center gap-2.5 rounded-full px-3.5 xl:inline-flex ${glassPillClass}`}
          >
            <span
              className="h-2 w-2 animate-pulse rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]"
              aria-hidden="true"
            />
            <Clock className="h-3.5 w-3.5 text-[#fbcfe8]" aria-hidden="true" />
            <span className="font-mono-tech text-[11px] font-semibold tracking-wider text-white">
              {clockText}
            </span>
          </div>
        </Tooltip>

        {/* Notification Bell Circle Button */}
        <Tooltip side="bottom" content={`${notificationCount} pending payout(s) awaiting dispatch`}>
          <button
            type="button"
            onClick={() => {
              playUiTap();
              onNotificationClick?.();
            }}
            aria-label="Pending payout notifications"
            className={`relative flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-white transition-colors hover:border-[#fbcfe8] ${glassPillClass}`}
          >
            <Bell className="h-4 w-4" />
            {notificationCount > 0 && (
              <span className="-top-1 -right-1 absolute flex h-4 min-w-4 items-center justify-center rounded-full bg-[#fbcfe8] px-1 font-mono-tech text-[9px] font-extrabold text-[#011d17] shadow-sm">
                {notificationCount}
              </span>
            )}
          </button>
        </Tooltip>

        {/* Organizer Profile Reusable <DropdownMenu /> */}
        <DropdownMenu
          align="right"
          ariaLabel="Organizer account menu"
          items={profileMenuItems}
          header={
            <div>
              <p className="font-nav-manrope text-xs font-bold text-white">{organizerName}</p>
              <p className="font-mono-tech text-[10px] text-[#fbcfe8] uppercase">Event Organizer</p>
            </div>
          }
          trigger={(isOpen) => (
            <span className="font-nav-manrope flex h-9 items-center gap-2 rounded-full border border-white/18 bg-black/50 py-1 pr-3 pl-1.5 text-xs font-semibold text-white transition-colors hover:border-[#fbcfe8] hover:bg-black/70">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#fbcfe8] font-mono-tech text-[10px] font-extrabold text-[#011d17]">
                LV
              </span>
              <span className="hidden max-w-[140px] truncate md:inline lg:max-w-[190px]">
                {organizerName}
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 text-white/70 transition-transform duration-200 ${
                  isOpen ? "rotate-180 text-[#fbcfe8]" : ""
                }`}
              />
            </span>
          )}
        />
      </div>
    </header>
  );
}
