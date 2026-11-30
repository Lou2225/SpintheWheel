"use client";

import { playUiTap } from "@/lib/audio/sound-effects";
import { useReducedMotion } from "@/lib/perf/quality-tier";
import { Calendar, ChevronDown, ChevronLeft, ChevronRight, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

export interface DatePickerPreset {
  label: string;
  /** Offset in days from today, or `null` to clear the date. */
  offsetDays: number | null;
}

export interface DatePickerProps {
  /** Selected calendar date in `YYYY-MM-DD` format, or `""` for no date. */
  value: string;
  /** Called with the new `YYYY-MM-DD` string (or `""` when cleared). */
  onChange: (nextDate: string) => void;
  /** Minimum selectable `YYYY-MM-DD` date (inclusive). */
  minDate?: string;
  /** Placeholder label when `value` is empty. */
  placeholder?: string;
  /** Accessible label for the trigger button. */
  ariaLabel?: string;
  /** Allows clearing the selected date (e.g. "No expiry"). */
  allowClear?: boolean;
  /** Optional quick-select preset chips rendered below the calendar grid. */
  presets?: readonly DatePickerPreset[];
  /** Additional classes for the trigger wrapper. */
  className?: string;
  /** Disables interaction. */
  disabled?: boolean;
}

interface CalendarCell {
  iso: string;
  day: number;
  inCurrentMonth: boolean;
  isToday: boolean;
  isDisabled: boolean;
}

interface PopoverCoords {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
  openAbove: boolean;
  surfaceBg: string;
}

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"] as const;
const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

const POPOVER_WIDTH = 286;
const POPOVER_EST_HEIGHT = 396;
const VIEWPORT_MARGIN = 12;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function toIsoDate(year: number, monthIndex: number, day: number): string {
  const m = String(monthIndex + 1).padStart(2, "0");
  const d = String(day).padStart(2, "0");
  return `${year}-${m}-${d}`;
}

function parseIsoDate(iso: string): { year: number; monthIndex: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  const day = Number(match[3]);
  if (monthIndex < 0 || monthIndex > 11 || day < 1 || day > 31) return null;
  return { year, monthIndex, day };
}

function getTodayIso(): string {
  const now = new Date();
  return toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
}

function addDaysToTodayIso(offsetDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return toIsoDate(d.getFullYear(), d.getMonth(), d.getDate());
}

function formatDisplayDate(iso: string): string {
  const parts = parseIsoDate(iso);
  if (!parts) return "";
  const monthShort = (MONTH_NAMES[parts.monthIndex] ?? "").slice(0, 3);
  return `${monthShort} ${parts.day}, ${parts.year}`;
}

function buildCalendarGrid(
  viewYear: number,
  viewMonthIndex: number,
  todayIso: string,
  minDate?: string,
): CalendarCell[] {
  const firstDayOfMonth = new Date(viewYear, viewMonthIndex, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonthIndex + 1, 0).getDate();
  const prevMonthLastDate = new Date(viewYear, viewMonthIndex, 0).getDate();

  const cells: CalendarCell[] = [];

  for (let i = firstDayOfMonth - 1; i >= 0; i--) {
    const day = prevMonthLastDate - i;
    const prevDate = new Date(viewYear, viewMonthIndex - 1, day);
    const iso = toIsoDate(prevDate.getFullYear(), prevDate.getMonth(), prevDate.getDate());
    cells.push({
      iso,
      day,
      inCurrentMonth: false,
      isToday: iso === todayIso,
      isDisabled: Boolean(minDate && iso < minDate),
    });
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const iso = toIsoDate(viewYear, viewMonthIndex, day);
    cells.push({
      iso,
      day,
      inCurrentMonth: true,
      isToday: iso === todayIso,
      isDisabled: Boolean(minDate && iso < minDate),
    });
  }

  const remaining = 42 - cells.length;
  for (let day = 1; day <= remaining; day++) {
    const nextDate = new Date(viewYear, viewMonthIndex + 1, day);
    const iso = toIsoDate(nextDate.getFullYear(), nextDate.getMonth(), nextDate.getDate());
    cells.push({
      iso,
      day,
      inCurrentMonth: false,
      isToday: iso === todayIso,
      isDisabled: Boolean(minDate && iso < minDate),
    });
  }

  return cells;
}

/**
 * Custom reusable glassmorphic Date Picker (`h-9` control height):
 * - Portal-mounted floating calendar popover (`createPortal`) so it never clips inside ScrollAreas
 * - Month/Year stepping, today indicator, min-date guard, optional clear & quick-select presets
 * - Zero external date-library dependencies, theme-aware via `--cms-popover-bg`
 */
export function DatePicker({
  value,
  onChange,
  minDate,
  placeholder = "No expiry",
  ariaLabel = "Select date",
  allowClear = true,
  presets,
  className = "",
  disabled = false,
}: DatePickerProps) {
  const reducedMotion = useReducedMotion();
  const [isOpen, setIsOpen] = useState(false);
  const [coords, setCoords] = useState<PopoverCoords | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDialogElement | null>(null);

  const todayIso = useMemo(() => getTodayIso(), []);
  const initialParts = parseIsoDate(value) ?? parseIsoDate(todayIso);

  const [viewYear, setViewYear] = useState(initialParts?.year ?? new Date().getFullYear());
  const [viewMonthIndex, setViewMonthIndex] = useState(
    initialParts?.monthIndex ?? new Date().getMonth(),
  );

  // Sync calendar viewport month when value changes externally
  useEffect(() => {
    const parsed = parseIsoDate(value);
    if (parsed) {
      setViewYear(parsed.year);
      setViewMonthIndex(parsed.monthIndex);
    }
  }, [value]);

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = Math.min(POPOVER_WIDTH, Math.max(240, vw - VIEWPORT_MARGIN * 2));
    const measuredH = popoverRef.current?.getBoundingClientRect().height ?? 0;
    const popH = measuredH > 100 ? measuredH : POPOVER_EST_HEIGHT;

    const spaceBelow = vh - rect.bottom - VIEWPORT_MARGIN;
    const spaceAbove = rect.top - VIEWPORT_MARGIN;

    // Smart vertical placement: open below if it fits, else flip above if it fits,
    // else clamp cleanly inside the viewport so it NEVER clips off top or bottom!
    let top: number;
    let openAbove = false;
    if (spaceBelow >= popH + 8) {
      top = rect.bottom + 8;
    } else if (spaceAbove >= popH + 8) {
      top = rect.top - popH - 8;
      openAbove = true;
    } else if (spaceAbove > spaceBelow) {
      top = Math.max(VIEWPORT_MARGIN, rect.top - popH - 8);
      openAbove = true;
    } else {
      top = Math.max(VIEWPORT_MARGIN, Math.min(vh - popH - VIEWPORT_MARGIN, rect.bottom + 8));
    }

    const left = clamp(
      rect.left,
      VIEWPORT_MARGIN,
      Math.max(VIEWPORT_MARGIN, vw - width - VIEWPORT_MARGIN),
    );
    const surfaceBg =
      getComputedStyle(trigger).getPropertyValue("--cms-popover-bg").trim() ||
      "rgba(4, 30, 25, 0.96)";

    setCoords({
      top,
      left,
      width,
      maxHeight: Math.max(220, vh - VIEWPORT_MARGIN * 2),
      openAbove,
      surfaceBg,
    });
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    updatePosition();
    const rafId = window.requestAnimationFrame(() => updatePosition());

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
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleKey);
      window.removeEventListener("resize", handleReposition);
      window.removeEventListener("scroll", handleReposition, true);
    };
  }, [isOpen, updatePosition]);

  const cells = useMemo(
    () => buildCalendarGrid(viewYear, viewMonthIndex, todayIso, minDate),
    [viewYear, viewMonthIndex, todayIso, minDate],
  );

  const stepMonth = (delta: number) => {
    playUiTap();
    const next = new Date(viewYear, viewMonthIndex + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonthIndex(next.getMonth());
  };

  const selectDate = (iso: string) => {
    playUiTap();
    onChange(iso);
    setIsOpen(false);
    triggerRef.current?.focus();
  };

  const displayLabel = value ? formatDisplayDate(value) : placeholder;

  return (
    <div className={`relative flex w-full items-center ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        onClick={() => {
          if (disabled) return;
          playUiTap();
          setIsOpen((prev) => !prev);
        }}
        className={`flex h-9 w-full items-center justify-between gap-2 rounded-xl border px-3 text-left text-xs font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#fbcfe8]/50 disabled:cursor-not-allowed disabled:opacity-50 ${
          isOpen
            ? "border-[#fbcfe8]/70 bg-black/50 text-white shadow-[0_0_0_2px_rgba(251,207,232,0.16)]"
            : "border-white/15 bg-black/35 text-white hover:border-white/30 hover:bg-black/45"
        }`}
      >
        <span
          className={`flex min-w-0 items-center gap-2 ${
            allowClear && value && !disabled ? "pr-6" : ""
          }`}
        >
          <Calendar className="h-3.5 w-3.5 shrink-0 text-[#fbcfe8]" aria-hidden="true" />
          <span className={`truncate font-mono-tech ${value ? "text-white" : "text-white/50"}`}>
            {displayLabel}
          </span>
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-white/55 transition-transform duration-150 ${
            isOpen ? "rotate-180 text-[#fbcfe8]" : ""
          }`}
          aria-hidden="true"
        />
      </button>

      {allowClear && value && !disabled && (
        <button
          type="button"
          aria-label="Clear date"
          onClick={() => {
            playUiTap();
            onChange("");
          }}
          className="absolute right-8 flex h-5 w-5 items-center justify-center rounded-full text-white/55 transition-colors hover:bg-white/15 hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#fbcfe8]"
        >
          <X className="h-3 w-3" />
        </button>
      )}

      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {isOpen && coords && (
              <motion.dialog
                key="date-picker-popover"
                ref={popoverRef}
                open
                aria-label={ariaLabel}
                initial={
                  reducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0, y: coords.openAbove ? 6 : -6, scale: 0.97 }
                }
                animate={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
                exit={
                  reducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0, y: coords.openAbove ? 6 : -6, scale: 0.97 }
                }
                transition={{ duration: reducedMotion ? 0.05 : 0.14 }}
                style={{
                  position: "fixed",
                  top: coords.top,
                  left: coords.left,
                  width: coords.width,
                  maxHeight: coords.maxHeight,
                  backgroundColor: coords.surfaceBg,
                }}
                className="custom-scroll-area z-[90] m-0 overflow-y-auto rounded-2xl border border-white/20 p-3.5 text-white shadow-[0_18px_48px_rgba(0,0,0,0.6)] backdrop-blur-2xl"
              >
                {/* Month / Year Navigation */}
                <div className="mb-2.5 flex items-center justify-between gap-1">
                  <button
                    type="button"
                    aria-label="Previous month"
                    onClick={() => stepMonth(-1)}
                    className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/12 bg-white/[0.06] text-white/80 transition-colors hover:border-white/25 hover:bg-white/15 hover:text-white"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>

                  <div className="flex items-center gap-1.5">
                    <span className="font-nav-manrope text-xs font-bold tracking-wide text-white">
                      {MONTH_NAMES[viewMonthIndex]} {viewYear}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        playUiTap();
                        const today = parseIsoDate(todayIso);
                        if (today) {
                          setViewYear(today.year);
                          setViewMonthIndex(today.monthIndex);
                        }
                      }}
                      className="rounded-md border border-white/15 bg-white/[0.06] px-1.5 py-0.5 font-mono-tech text-[9px] font-semibold text-[#fbcfe8] transition-colors hover:bg-white/15"
                    >
                      Today
                    </button>
                  </div>

                  <button
                    type="button"
                    aria-label="Next month"
                    onClick={() => stepMonth(1)}
                    className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/12 bg-white/[0.06] text-white/80 transition-colors hover:border-white/25 hover:bg-white/15 hover:text-white"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* Weekday Labels */}
                <div className="mb-1 grid grid-cols-7 text-center">
                  {WEEKDAYS.map((day) => (
                    <span
                      key={day}
                      className="py-1 font-mono-tech text-[10px] font-semibold text-white/45"
                    >
                      {day}
                    </span>
                  ))}
                </div>

                {/* Calendar Days Grid */}
                <div className="grid grid-cols-7 gap-0.5">
                  {cells.map((cell) => {
                    const isSelected = value === cell.iso;
                    return (
                      <button
                        key={cell.iso}
                        type="button"
                        disabled={cell.isDisabled}
                        onClick={() => selectDate(cell.iso)}
                        className={`flex h-8 w-full items-center justify-center rounded-lg font-mono-tech text-[11px] font-semibold transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#fbcfe8] ${
                          isSelected
                            ? "bg-[#fbcfe8] font-bold text-[#041814] shadow-[0_2px_10px_rgba(251,207,232,0.4)]"
                            : cell.isDisabled
                              ? "cursor-not-allowed text-white/20"
                              : cell.inCurrentMonth
                                ? cell.isToday
                                  ? "border border-[#fbcfe8]/55 bg-white/10 text-[#fbcfe8] hover:bg-white/20"
                                  : "text-white/90 hover:bg-white/14"
                                : "text-white/32 hover:bg-white/8 hover:text-white/65"
                        }`}
                      >
                        {cell.day}
                      </button>
                    );
                  })}
                </div>

                {/* Quick Presets Footer */}
                {presets && presets.length > 0 && (
                  <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-white/12 pt-2.5">
                    {presets.map((preset) => {
                      const targetIso =
                        preset.offsetDays === null ? "" : addDaysToTodayIso(preset.offsetDays);
                      const isActivePreset = value === targetIso;
                      return (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => selectDate(targetIso)}
                          className={`rounded-lg border px-2 py-1 font-mono-tech text-[10px] font-semibold transition-colors ${
                            isActivePreset
                              ? "border-[#fbcfe8]/70 bg-[#fbcfe8]/20 text-[#fbcfe8]"
                              : "border-white/12 bg-white/[0.05] text-white/75 hover:border-white/25 hover:bg-white/12 hover:text-white"
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </motion.dialog>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </div>
  );
}
