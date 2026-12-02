"use client";

import { playUiTap } from "@/lib/audio/sound-effects";
import { Check, ChevronDown, type LucideIcon } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export interface DropdownOption<T extends string = string> {
  value: T;
  label: string;
  description?: string;
  badgeColor?: string;
}

export interface DropdownSelectProps<T extends string = string> {
  id?: string;
  value: T;
  options: readonly DropdownOption<T>[];
  onChange: (value: T) => void;
  icon?: LucideIcon;
  ariaLabel?: string;
  shape?: "rounded" | "pill";
  size?: "sm" | "md";
  className?: string;
}

interface SelectMenuCoords {
  top?: number;
  bottom?: number;
  left: number;
  minWidth: number;
  maxWidth: number;
  maxHeight: number;
  surfaceBg: string;
}

const MAX_DROPDOWN_WIDTH = 290;
const DROPDOWN_VIEWPORT_MARGIN = 12;

/**
 * Reusable Frosted Glass Dropdown Select component (`DropdownSelect`) with portal-mounted
 * popover surface (`--cms-popover-bg`), zero clipping inside `<ScrollArea />`,
 * automatic upward flip near viewport bottom, outside-click dismissal, and Escape handling.
 */
export function DropdownSelect<T extends string = string>({
  id,
  value,
  options,
  onChange,
  icon: Icon,
  ariaLabel = "Select option",
  shape = "rounded",
  size = "md",
  className,
}: DropdownSelectProps<T>) {
  const [isOpen, setIsOpen] = useState(false);
  const [coords, setCoords] = useState<SelectMenuCoords | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const selected = options.find((opt) => opt.value === value) ?? options[0];
  const heightClass = size === "sm" ? "h-9" : "h-10";
  const radiusClass = shape === "pill" ? "rounded-full" : "rounded-xl";

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const measuredH = menuRef.current?.getBoundingClientRect().height ?? 0;
    const estHeight = measuredH > 40 ? measuredH : Math.min(300, options.length * 48 + 18);
    const spaceBelow = vh - rect.bottom - DROPDOWN_VIEWPORT_MARGIN;
    const spaceAbove = rect.top - DROPDOWN_VIEWPORT_MARGIN;

    // Smart vertical flip: open toward whichever direction fits best, with dynamic maxHeight
    const openAbove = spaceBelow < estHeight + 8 && spaceAbove > spaceBelow;
    const availableSpace = Math.max(140, (openAbove ? spaceAbove : spaceBelow) - 8);
    const maxHeight = Math.min(320, availableSpace);

    const maxWidth = Math.min(MAX_DROPDOWN_WIDTH, Math.max(180, vw - DROPDOWN_VIEWPORT_MARGIN * 2));
    const minWidth = Math.min(Math.max(rect.width, 190), maxWidth);
    const effectiveWidth = Math.min(
      maxWidth,
      Math.max(minWidth, menuRef.current?.offsetWidth ?? minWidth),
    );
    const left = Math.min(
      Math.max(DROPDOWN_VIEWPORT_MARGIN, rect.left),
      Math.max(DROPDOWN_VIEWPORT_MARGIN, vw - effectiveWidth - DROPDOWN_VIEWPORT_MARGIN),
    );
    const surfaceBg =
      getComputedStyle(trigger).getPropertyValue("--cms-popover-bg").trim() ||
      "rgba(4, 30, 25, 0.96)";

    setCoords({
      top: openAbove ? undefined : Math.max(DROPDOWN_VIEWPORT_MARGIN, rect.bottom + 6),
      bottom: openAbove ? Math.max(DROPDOWN_VIEWPORT_MARGIN, vh - rect.top + 6) : undefined,
      left,
      minWidth,
      maxWidth,
      maxHeight,
      surfaceBg,
    });
  }, [options.length]);

  useEffect(() => {
    if (!isOpen) return;
    updatePosition();
    const rafId = window.requestAnimationFrame(() => updatePosition());

    const handleOutsideClick = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        triggerRef.current &&
        !triggerRef.current.contains(target) &&
        menuRef.current &&
        !menuRef.current.contains(target)
      ) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };
    const handleReposition = () => updatePosition();

    window.addEventListener("mousedown", handleOutsideClick);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleReposition);
    window.addEventListener("scroll", handleReposition, true);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("mousedown", handleOutsideClick);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleReposition);
      window.removeEventListener("scroll", handleReposition, true);
    };
  }, [isOpen, updatePosition]);

  const portalMenu = (
    <AnimatePresence>
      {isOpen && coords && (
        <motion.div
          ref={menuRef}
          initial={{ opacity: 0, y: coords.bottom ? 6 : -6, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: coords.bottom ? 6 : -6, scale: 0.97 }}
          transition={{ duration: 0.14 }}
          style={{
            backgroundColor: coords.surfaceBg,
            top: coords.top,
            bottom: coords.bottom,
            left: coords.left,
            minWidth: coords.minWidth,
            maxWidth: coords.maxWidth,
            maxHeight: coords.maxHeight,
          }}
          className="custom-scroll-area fixed z-[85] w-max overflow-y-auto rounded-2xl border border-white/22 p-1.5 shadow-[0_20px_50px_rgba(0,0,0,0.75)] backdrop-blur-2xl"
        >
          {options.map((opt) => {
            const isSelected = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  playUiTap();
                  onChange(opt.value);
                  setIsOpen(false);
                }}
                className={`flex w-full cursor-pointer items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-left text-xs transition-colors ${
                  isSelected
                    ? "bg-[#fbcfe8]/18 font-bold text-[#fbcfe8]"
                    : "text-white/90 hover:bg-white/10 hover:text-white"
                }`}
              >
                <div className="flex min-w-0 items-center gap-2">
                  {opt.badgeColor && (
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: opt.badgeColor }}
                    />
                  )}
                  <div className="min-w-0">
                    <p className="font-nav-manrope truncate">{opt.label}</p>
                    {opt.description && (
                      <p className="truncate text-[10px] text-white/60">{opt.description}</p>
                    )}
                  </div>
                </div>
                {isSelected && <Check className="h-3.5 w-3.5 shrink-0 text-[#fbcfe8]" />}
              </button>
            );
          })}
        </motion.div>
      )}
    </AnimatePresence>
  );

  return (
    <div className={["relative inline-block w-full min-w-0", className].filter(Boolean).join(" ")}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        aria-label={ariaLabel}
        aria-expanded={isOpen}
        onClick={() => {
          playUiTap();
          setIsOpen((prev) => !prev);
        }}
        className={`flex ${heightClass} w-full cursor-pointer items-center justify-between gap-2 ${radiusClass} border border-white/18 bg-black/40 px-3 text-left text-xs font-semibold text-white transition-colors hover:border-white/35 focus:border-[#fbcfe8] focus:outline-none`}
      >
        <span className="flex min-w-0 items-center gap-2">
          {Icon && <Icon className="h-3.5 w-3.5 shrink-0 text-[#fbcfe8]" />}
          {selected?.badgeColor && (
            <span
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: selected.badgeColor }}
            />
          )}
          <span className="truncate">{selected?.label ?? value}</span>
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-white/60 transition-transform duration-200 ${
            isOpen ? "rotate-180 text-[#fbcfe8]" : ""
          }`}
        />
      </button>

      {typeof document !== "undefined" ? createPortal(portalMenu, document.body) : null}
    </div>
  );
}

export interface DropdownMenuItem {
  id: string;
  label: string;
  icon: LucideIcon;
  href?: string;
  onSelect?: () => void;
  tone?: "default" | "accent" | "danger";
  dividerBefore?: boolean;
}

export interface DropdownMenuProps {
  trigger: (isOpen: boolean) => ReactNode;
  items: readonly DropdownMenuItem[];
  align?: "left" | "right";
  ariaLabel?: string;
  header?: ReactNode;
  menuWidthClass?: string;
  className?: string;
}

/**
 * Reusable Frosted Glass Action Dropdown Menu (`DropdownMenu`) shared across the TopBar
 * Organizer Profile menu and action popovers. Uses portal mounting to avoid ScrollArea clipping.
 */
export function DropdownMenu({
  trigger,
  items,
  align = "right",
  ariaLabel = "Menu options",
  header,
  menuWidthClass = "w-56",
  className,
}: DropdownMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [coords, setCoords] = useState<{
    top?: number;
    bottom?: number;
    left: number;
    maxWidth: number;
    maxHeight: number;
    surfaceBg: string;
  } | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const measuredH = menuRef.current?.getBoundingClientRect().height ?? 0;
    const estHeight =
      measuredH > 40 ? measuredH : Math.min(340, items.length * 40 + (header ? 60 : 16));
    const spaceBelow = vh - rect.bottom - DROPDOWN_VIEWPORT_MARGIN;
    const spaceAbove = rect.top - DROPDOWN_VIEWPORT_MARGIN;

    const openAbove = spaceBelow < estHeight + 8 && spaceAbove > spaceBelow;
    const maxHeight = Math.min(340, Math.max(150, (openAbove ? spaceAbove : spaceBelow) - 8));

    const maxWidth = Math.max(180, vw - DROPDOWN_VIEWPORT_MARGIN * 2);
    const estWidth = Math.min(maxWidth, menuRef.current?.offsetWidth || 224);
    const rawLeft = align === "right" ? rect.right - estWidth : rect.left;
    const left = Math.min(
      Math.max(DROPDOWN_VIEWPORT_MARGIN, rawLeft),
      Math.max(DROPDOWN_VIEWPORT_MARGIN, vw - estWidth - DROPDOWN_VIEWPORT_MARGIN),
    );

    const surfaceBg =
      getComputedStyle(trigger).getPropertyValue("--cms-popover-bg").trim() ||
      "rgba(4, 30, 25, 0.96)";

    setCoords({
      top: openAbove ? undefined : Math.max(DROPDOWN_VIEWPORT_MARGIN, rect.bottom + 8),
      bottom: openAbove ? Math.max(DROPDOWN_VIEWPORT_MARGIN, vh - rect.top + 8) : undefined,
      left,
      maxWidth,
      maxHeight,
      surfaceBg,
    });
  }, [align, header, items.length]);

  useEffect(() => {
    if (!isOpen) return;
    updatePosition();
    const rafId = window.requestAnimationFrame(() => updatePosition());

    const handleOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        triggerRef.current &&
        !triggerRef.current.contains(target) &&
        menuRef.current &&
        !menuRef.current.contains(target)
      ) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };
    const handleReposition = () => updatePosition();

    window.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleReposition);
    window.addEventListener("scroll", handleReposition, true);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleReposition);
      window.removeEventListener("scroll", handleReposition, true);
    };
  }, [isOpen, updatePosition]);

  const portalMenu = (
    <AnimatePresence>
      {isOpen && coords && (
        <motion.div
          ref={menuRef}
          role="menu"
          initial={{ opacity: 0, y: coords.bottom ? 6 : -6, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: coords.bottom ? 6 : -6, scale: 0.97 }}
          transition={{ duration: 0.14 }}
          style={{
            backgroundColor: coords.surfaceBg,
            top: coords.top,
            bottom: coords.bottom,
            left: coords.left,
            maxWidth: coords.maxWidth,
            maxHeight: coords.maxHeight,
          }}
          className={`custom-scroll-area fixed z-[85] ${menuWidthClass} overflow-y-auto rounded-2xl border border-white/22 p-1.5 shadow-[0_20px_50px_rgba(0,0,0,0.75)] backdrop-blur-2xl`}
        >
          {header && <div className="mb-1 border-b border-white/10 px-3 py-2">{header}</div>}

          <div className="space-y-0.5">
            {items.map((item) => {
              const Icon = item.icon;
              const textToneClass =
                item.tone === "accent"
                  ? "text-[#fbcfe8]"
                  : item.tone === "danger"
                    ? "text-rose-300"
                    : "text-white/90";

              const itemInner = (
                <>
                  <Icon
                    className={`h-3.5 w-3.5 shrink-0 ${
                      item.tone === "danger" ? "text-rose-400" : "text-[#fbcfe8]"
                    }`}
                    aria-hidden="true"
                  />
                  <span className="truncate">{item.label}</span>
                </>
              );

              return (
                <div
                  key={item.id}
                  className={item.dividerBefore ? "mt-1 border-t border-white/10 pt-1" : ""}
                >
                  {item.href ? (
                    <Link
                      role="menuitem"
                      href={item.href}
                      onClick={() => {
                        playUiTap();
                        setIsOpen(false);
                      }}
                      className={`font-nav-manrope flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors hover:bg-white/10 ${textToneClass}`}
                    >
                      {itemInner}
                    </Link>
                  ) : (
                    <button
                      role="menuitem"
                      type="button"
                      onClick={() => {
                        playUiTap();
                        setIsOpen(false);
                        item.onSelect?.();
                      }}
                      className={`font-nav-manrope flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold transition-colors hover:bg-white/10 ${textToneClass}`}
                    >
                      {itemInner}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  return (
    <div className={`relative inline-block ${className ?? ""}`}>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-label={ariaLabel}
        onClick={() => {
          playUiTap();
          setIsOpen((prev) => !prev);
        }}
        className="w-full cursor-pointer focus-visible:outline-none"
      >
        {trigger(isOpen)}
      </button>

      {typeof document !== "undefined" ? createPortal(portalMenu, document.body) : null}
    </div>
  );
}
