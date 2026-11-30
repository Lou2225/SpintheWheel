"use client";

import { DropdownMenu, type DropdownMenuItem } from "@/components/ui/dropdown";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tooltip } from "@/components/ui/tooltip";
import { playUiTap } from "@/lib/audio/sound-effects";
import { useReducedMotion } from "@/lib/perf/quality-tier";
import {
  AlertTriangle,
  ArrowUpRight,
  Bell,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  Clock,
  Compass,
  Info,
  Lock,
  type LucideIcon,
  Search,
  Settings,
  Sparkles,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

export interface WorkspaceNotificationItem {
  id: string;
  title: string;
  description: string;
  tone: "warning" | "info" | "success" | "danger";
  timestampLabel?: string;
  actionLabel?: string;
  onClick: () => void;
}

export interface WorkspaceSearchSuggestion {
  id: string;
  group: "Recommended" | "Events" | "Participants" | "Invites" | "Prizes" | "Quick Actions";
  title: string;
  subtitle?: string;
  badge?: string;
  icon?: LucideIcon;
  onSelect: () => void;
}

export interface WorkspaceTopBarProps {
  brandTitle?: string;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  searchPlaceholder?: string;
  searchSuggestions?: readonly WorkspaceSearchSuggestion[];
  notifications?: readonly WorkspaceNotificationItem[];
  onOpenSettings?: () => void;
  organizerName?: string;
  onLockSession?: () => void;
}

const READ_NOTIFS_KEY = "stw_admin_read_notifs_v1";

function readDismissedNotifIds(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = window.sessionStorage.getItem(READ_NOTIFS_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw) as unknown;
    return Array.isArray(arr)
      ? new Set(arr.filter((x): x is string => typeof x === "string"))
      : new Set();
  } catch {
    return new Set();
  }
}

function writeDismissedNotifIds(ids: Set<string>): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(READ_NOTIFS_KEY, JSON.stringify([...ids]));
  } catch {
    // Ignore storage errors
  }
}

/**
 * Interactive Frosted Glass Top Bar (`prompt.md` + Futuristic Command Search & Notifications):
 * - Left: Brand + Global Search Pill (`CTRL K`) with live grouped suggestions, recommendations & keyboard navigation
 * - Right: Real-Time Clock (`xl+`), interactive Notifications Bell Popover with unread counter, and Organizer Profile Menu
 */
export function WorkspaceTopBar({
  brandTitle = "Spin the Wheel",
  searchQuery,
  onSearchChange,
  searchPlaceholder = "Search events, winners, invites, prizes...",
  searchSuggestions = [],
  notifications = [],
  onOpenSettings,
  organizerName = "LouValdellon",
  onLockSession,
}: WorkspaceTopBarProps) {
  const reducedMotion = useReducedMotion();
  const [clockText, setClockText] = useState("LIVE");
  const [isCompactViewport, setIsCompactViewport] = useState(false);

  // Command Search Popover state
  const searchWrapRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const searchMenuRef = useRef<HTMLDivElement | null>(null);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [activeSuggestionIdx, setActiveSuggestionIdx] = useState(0);
  const [searchCoords, setSearchCoords] = useState<{
    top: number;
    left: number;
    width: number;
    surfaceBg: string;
  } | null>(null);

  // Notifications Popover state
  const notifBtnRef = useRef<HTMLButtonElement | null>(null);
  const notifMenuRef = useRef<HTMLDialogElement | null>(null);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [readNotifIds, setReadNotifIds] = useState<Set<string>>(() => new Set());
  const [notifCoords, setNotifCoords] = useState<{
    top: number;
    left: number;
    width: number;
    surfaceBg: string;
  } | null>(null);

  useEffect(() => {
    setReadNotifIds(readDismissedNotifIds());
  }, []);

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
        setIsNotifOpen(false);
        setIsSearchOpen(true);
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

  const updateSearchCoords = useCallback(() => {
    const el = searchWrapRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const width = Math.min(460, Math.max(rect.width, Math.min(340, vw - 24)));
    const left = Math.max(12, Math.min(rect.left, vw - width - 12));
    const surfaceBg =
      getComputedStyle(el).getPropertyValue("--cms-popover-bg").trim() || "rgba(4, 30, 25, 0.96)";
    setSearchCoords({ top: rect.bottom + 8, left, width, surfaceBg });
  }, []);

  const updateNotifCoords = useCallback(() => {
    const el = notifBtnRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const width = Math.min(360, vw - 24);
    const left = Math.max(12, Math.min(rect.right - width, vw - width - 12));
    const surfaceBg =
      getComputedStyle(el).getPropertyValue("--cms-popover-bg").trim() || "rgba(4, 30, 25, 0.96)";
    setNotifCoords({ top: rect.bottom + 10, left, width, surfaceBg });
  }, []);

  useEffect(() => {
    if (!isSearchOpen) return;
    updateSearchCoords();
    const onOutside = (e: MouseEvent) => {
      const t = e.target as Node;
      if (
        searchWrapRef.current &&
        !searchWrapRef.current.contains(t) &&
        searchMenuRef.current &&
        !searchMenuRef.current.contains(t)
      ) {
        setIsSearchOpen(false);
      }
    };
    window.addEventListener("mousedown", onOutside);
    window.addEventListener("resize", updateSearchCoords);
    return () => {
      window.removeEventListener("mousedown", onOutside);
      window.removeEventListener("resize", updateSearchCoords);
    };
  }, [isSearchOpen, updateSearchCoords]);

  useEffect(() => {
    if (!isNotifOpen) return;
    updateNotifCoords();
    const onOutside = (e: MouseEvent) => {
      const t = e.target as Node;
      if (
        notifBtnRef.current &&
        !notifBtnRef.current.contains(t) &&
        notifMenuRef.current &&
        !notifMenuRef.current.contains(t)
      ) {
        setIsNotifOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsNotifOpen(false);
    };
    window.addEventListener("mousedown", onOutside);
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", updateNotifCoords);
    return () => {
      window.removeEventListener("mousedown", onOutside);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", updateNotifCoords);
    };
  }, [isNotifOpen, updateNotifCoords]);

  const groupedSuggestions = useMemo(() => {
    const groups = new Map<WorkspaceSearchSuggestion["group"], WorkspaceSearchSuggestion[]>();
    for (const item of searchSuggestions) {
      const list = groups.get(item.group) ?? [];
      list.push(item);
      groups.set(item.group, list);
    }
    return [...groups.entries()];
  }, [searchSuggestions]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !readNotifIds.has(n.id)).length,
    [notifications, readNotifIds],
  );

  const markNotifRead = (id: string) => {
    setReadNotifIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      writeDismissedNotifIds(next);
      return next;
    });
  };

  const markAllNotifsRead = () => {
    playUiTap();
    setReadNotifIds((prev) => {
      const next = new Set(prev);
      for (const n of notifications) next.add(n.id);
      writeDismissedNotifIds(next);
      return next;
    });
  };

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

  const flatSuggestions = searchSuggestions;
  const initials =
    organizerName
      .split(/[\s.@_-]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase() ?? "")
      .join("") || "AD";

  return (
    <header
      style={{ backgroundColor: "var(--cms-popover-bg)" }}
      className="sticky top-0 z-30 flex h-14 w-full shrink-0 items-center justify-between gap-2 border-b border-white/15 px-3 sm:h-16 sm:gap-3 sm:px-6 lg:px-7"
    >
      {/* LEFT: Brand Logo + Global Command Search Pill */}
      <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-4">
        <div className="flex shrink-0 items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-full border border-white/25 bg-white/10 text-[#fbcfe8]">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="font-heading-galada hidden pt-1 text-2xl tracking-normal text-white md:inline-block">
            {brandTitle}
          </span>
        </div>

        {/* Global Search Pill Input with CTRL K + Live Suggestions */}
        <div ref={searchWrapRef} className="relative min-w-0 max-w-md flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-3.5 w-3.5 -translate-y-1/2 text-white/60 sm:left-4" />
          <input
            ref={searchInputRef}
            type="text"
            role="combobox"
            aria-expanded={isSearchOpen}
            aria-controls="global-command-suggestions"
            aria-autocomplete="list"
            value={searchQuery}
            onFocus={() => {
              setIsNotifOpen(false);
              setActiveSuggestionIdx(0);
              setIsSearchOpen(true);
            }}
            onChange={(e) => {
              onSearchChange(e.target.value);
              setActiveSuggestionIdx(0);
              if (!isSearchOpen) setIsSearchOpen(true);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setIsSearchOpen(false);
                searchInputRef.current?.blur();
              } else if (e.key === "ArrowDown" && flatSuggestions.length > 0) {
                e.preventDefault();
                setActiveSuggestionIdx((prev) => (prev + 1) % flatSuggestions.length);
              } else if (e.key === "ArrowUp" && flatSuggestions.length > 0) {
                e.preventDefault();
                setActiveSuggestionIdx(
                  (prev) => (prev - 1 + flatSuggestions.length) % flatSuggestions.length,
                );
              } else if (e.key === "Enter" && flatSuggestions.length > 0) {
                e.preventDefault();
                const chosen = flatSuggestions[activeSuggestionIdx];
                if (chosen) {
                  playUiTap();
                  chosen.onSelect();
                  setIsSearchOpen(false);
                }
              }
            }}
            placeholder={isCompactViewport ? "Search…" : searchPlaceholder}
            aria-label="Global workspace search"
            className={`font-nav-manrope h-9 w-full rounded-full pr-9 pl-9 text-xs font-medium text-white placeholder:text-white/55 transition-colors focus:border-[#fbcfe8] focus:outline-none sm:h-10 sm:pr-16 sm:pl-10 ${glassPillClass}`}
          />
          {searchQuery ? (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                playUiTap();
                onSearchChange("");
                searchInputRef.current?.focus();
              }}
              className="absolute top-1/2 right-2.5 flex h-5 w-5 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-white/12 text-white/75 hover:bg-white/20 hover:text-white"
            >
              <X className="h-3 w-3" />
            </button>
          ) : (
            <kbd className="pointer-events-none absolute top-1/2 right-3 hidden -translate-y-1/2 rounded-full border border-white/15 bg-black/45 px-2 py-0.5 font-mono-tech text-[10px] font-semibold text-white/75 sm:inline-block">
              CTRL K
            </kbd>
          )}
        </div>
      </div>

      {/* RIGHT: Real-Time Clock Pill + Interactive Notification Bell + Profile Menu */}
      <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
        <Tooltip
          side="bottom"
          content="Real-time studio telemetry sync is active (auto-updates live)"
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

        {/* Interactive Notification Bell */}
        <button
          ref={notifBtnRef}
          type="button"
          aria-expanded={isNotifOpen}
          aria-haspopup="dialog"
          onClick={() => {
            playUiTap();
            setIsSearchOpen(false);
            setIsNotifOpen((prev) => !prev);
          }}
          aria-label={`Notifications (${unreadCount} unread)`}
          className={`relative flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-white transition-colors hover:border-[#fbcfe8] ${
            isNotifOpen ? "border-[#fbcfe8] bg-white/15 text-[#fbcfe8]" : glassPillClass
          }`}
        >
          <Bell className="h-4 w-4" />
          {unreadCount > 0 && (
            <span className="-top-1 -right-1 absolute flex h-4 min-w-4 items-center justify-center rounded-full bg-[#fbcfe8] px-1 font-mono-tech text-[9px] font-extrabold text-[#011d17] shadow-sm">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </button>

        {/* Organizer Profile Menu */}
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
                {initials}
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

      {/* PORTAL 1: COMMAND SEARCH SUGGESTIONS & RECOMMENDATIONS */}
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {isSearchOpen && searchCoords && (
              <motion.div
                id="global-command-suggestions"
                ref={searchMenuRef}
                initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.97 }}
                animate={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
                exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.97 }}
                transition={{ duration: reducedMotion ? 0.05 : 0.14 }}
                style={{
                  top: searchCoords.top,
                  left: searchCoords.left,
                  width: searchCoords.width,
                  backgroundColor: searchCoords.surfaceBg,
                }}
                className="fixed z-[85] overflow-hidden rounded-2xl border border-white/22 text-white shadow-[0_22px_60px_rgba(0,0,0,0.75)] backdrop-blur-2xl"
              >
                <div className="flex items-center justify-between border-b border-white/10 px-3.5 py-2">
                  <span className="font-mono-tech text-[10px] font-bold tracking-widest text-[#fbcfe8] uppercase">
                    {searchQuery.trim()
                      ? `Matches for "${searchQuery.trim()}"`
                      : "Recommended & Quick Jump"}
                  </span>
                  <span className="font-mono-tech text-[10px] text-white/45">↑↓ · Enter · Esc</span>
                </div>

                {groupedSuggestions.length === 0 ? (
                  <div className="px-4 py-8 text-center">
                    <p className="text-xs font-bold text-white/85">No matching results found</p>
                    <p className="mt-1 text-[11px] text-white/55">
                      Try searching an event title, winner name, invite code, or setting.
                    </p>
                  </div>
                ) : (
                  <ScrollArea maxHeightClass="max-h-[340px]" className="p-2">
                    <div className="space-y-2.5">
                      {groupedSuggestions.map(([groupName, items]) => (
                        <div key={groupName}>
                          <p className="px-2.5 pb-1 font-mono-tech text-[9px] font-bold tracking-[0.16em] text-white/45 uppercase">
                            {groupName}
                          </p>
                          <div className="space-y-0.5">
                            {items.map((item) => {
                              const flatIdx = flatSuggestions.indexOf(item);
                              const isHighlighted = flatIdx === activeSuggestionIdx;
                              const ItemIcon = item.icon ?? Sparkles;
                              return (
                                <button
                                  key={item.id}
                                  type="button"
                                  onMouseEnter={() => setActiveSuggestionIdx(flatIdx)}
                                  onClick={() => {
                                    playUiTap();
                                    item.onSelect();
                                    setIsSearchOpen(false);
                                  }}
                                  className={`flex w-full cursor-pointer items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors ${
                                    isHighlighted
                                      ? "bg-[#fbcfe8]/18 text-white"
                                      : "text-white/85 hover:bg-white/10"
                                  }`}
                                >
                                  <div className="flex min-w-0 items-center gap-2.5">
                                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/12 bg-black/40 text-[#fbcfe8]">
                                      <ItemIcon className="h-3.5 w-3.5" />
                                    </span>
                                    <div className="min-w-0">
                                      <p className="truncate text-xs font-bold">{item.title}</p>
                                      {item.subtitle && (
                                        <p className="truncate text-[10px] text-white/55">
                                          {item.subtitle}
                                        </p>
                                      )}
                                    </div>
                                  </div>
                                  <div className="flex shrink-0 items-center gap-1.5">
                                    {item.badge && (
                                      <span className="rounded-full border border-white/15 bg-black/40 px-2 py-0.5 font-mono-tech text-[9px] font-bold text-[#fbcfe8] uppercase">
                                        {item.badge}
                                      </span>
                                    )}
                                    <ArrowUpRight className="h-3.5 w-3.5 text-white/45" />
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  </ScrollArea>
                )}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}

      {/* PORTAL 2: INTERACTIVE NOTIFICATIONS POPOVER */}
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {isNotifOpen && notifCoords && (
              <motion.dialog
                open
                ref={notifMenuRef}
                aria-label="Studio notifications"
                initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.97 }}
                animate={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
                exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.97 }}
                transition={{ duration: reducedMotion ? 0.05 : 0.14 }}
                style={{
                  top: notifCoords.top,
                  left: notifCoords.left,
                  width: notifCoords.width,
                  backgroundColor: notifCoords.surfaceBg,
                }}
                className="fixed z-[85] m-0 overflow-hidden rounded-2xl border border-white/22 p-0 text-left text-white shadow-[0_22px_60px_rgba(0,0,0,0.75)] backdrop-blur-2xl"
              >
                <div className="flex items-center justify-between border-b border-white/12 px-4 py-3">
                  <div className="flex items-center gap-2">
                    <Bell className="h-3.5 w-3.5 text-[#fbcfe8]" />
                    <span className="font-mono-tech text-[11px] font-bold tracking-wider uppercase">
                      Notifications
                    </span>
                    {unreadCount > 0 && (
                      <span className="rounded-full bg-[#fbcfe8]/20 px-2 py-0.5 font-mono-tech text-[10px] font-bold text-[#fbcfe8]">
                        {unreadCount} new
                      </span>
                    )}
                  </div>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={markAllNotifsRead}
                      className="inline-flex cursor-pointer items-center gap-1 font-mono-tech text-[10px] font-bold text-white/65 transition-colors hover:text-[#fbcfe8]"
                    >
                      <CheckCheck className="h-3 w-3" />
                      <span>Mark read</span>
                    </button>
                  )}
                </div>

                {notifications.length === 0 ? (
                  <div className="flex flex-col items-center justify-center px-5 py-9 text-center">
                    <CheckCircle2 className="mb-2 h-7 w-7 text-emerald-400" />
                    <p className="text-xs font-bold text-white">All caught up</p>
                    <p className="mt-1 text-[11px] text-white/55">
                      No pending payouts, expiring invites, or budget alerts right now.
                    </p>
                  </div>
                ) : (
                  <ScrollArea maxHeightClass="max-h-[360px]" className="p-2">
                    <div className="space-y-1.5">
                      {notifications.map((notif) => {
                        const isUnread = !readNotifIds.has(notif.id);
                        const ToneIcon =
                          notif.tone === "warning" || notif.tone === "danger"
                            ? AlertTriangle
                            : notif.tone === "success"
                              ? CheckCircle2
                              : Info;
                        const toneColor =
                          notif.tone === "danger"
                            ? "text-rose-400 bg-rose-500/15 border-rose-400/30"
                            : notif.tone === "warning"
                              ? "text-amber-300 bg-amber-500/15 border-amber-400/30"
                              : notif.tone === "success"
                                ? "text-emerald-300 bg-emerald-500/15 border-emerald-400/30"
                                : "text-sky-300 bg-sky-500/15 border-sky-400/30";

                        return (
                          <button
                            key={notif.id}
                            type="button"
                            onClick={() => {
                              playUiTap();
                              markNotifRead(notif.id);
                              setIsNotifOpen(false);
                              notif.onClick();
                            }}
                            className={`flex w-full cursor-pointer items-start gap-2.5 rounded-xl border p-2.5 text-left transition-colors ${
                              isUnread
                                ? "border-white/18 bg-white/[0.08] hover:border-[#fbcfe8]/50"
                                : "border-white/8 bg-black/25 opacity-75 hover:opacity-100"
                            }`}
                          >
                            <span
                              className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${toneColor}`}
                            >
                              <ToneIcon className="h-3.5 w-3.5" />
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <p className="truncate text-xs font-bold text-white">
                                  {notif.title}
                                </p>
                                {isUnread && (
                                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#fbcfe8]" />
                                )}
                              </div>
                              <p className="mt-0.5 text-[11px] leading-snug text-white/65">
                                {notif.description}
                              </p>
                              <div className="mt-1.5 flex items-center justify-between gap-2 font-mono-tech text-[10px]">
                                <span className="text-[#fbcfe8]">
                                  {notif.actionLabel ?? "Open →"}
                                </span>
                                {notif.timestampLabel && (
                                  <span className="text-white/45">{notif.timestampLabel}</span>
                                )}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </ScrollArea>
                )}
              </motion.dialog>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </header>
  );
}
