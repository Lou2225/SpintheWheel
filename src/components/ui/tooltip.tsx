"use client";

import { Info } from "lucide-react";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export interface TooltipProps {
  content: ReactNode;
  side?: "top" | "right" | "bottom" | "left";
  disabled?: boolean;
  children: ReactNode;
  className?: string;
}

interface TooltipCoords {
  top?: number;
  bottom?: number;
  left?: number;
  right?: number;
  transform?: string;
  surfaceBg: string;
}

/**
 * Reusable accessible portal-mounted Tooltip (`role="tooltip"`) for collapsed sidebar icons,
 * operational metrics, and action controls. Portal rendering prevents clipping inside cards or ScrollAreas.
 */
export function Tooltip({
  content,
  side = "top",
  disabled = false,
  children,
  className,
}: TooltipProps) {
  const [visible, setVisible] = useState(false);
  const [coords, setCoords] = useState<TooltipCoords | null>(null);
  const anchorRef = useRef<HTMLSpanElement | null>(null);

  const updateCoords = useCallback(() => {
    const el = anchorRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const surfaceBg =
      getComputedStyle(el).getPropertyValue("--cms-popover-bg").trim() || "rgba(4, 30, 25, 0.96)";

    if (side === "right") {
      setCoords({
        top: rect.top + rect.height / 2,
        left: Math.min(window.innerWidth - 245, rect.right + 10),
        transform: "translateY(-50%)",
        surfaceBg,
      });
      return;
    }

    if (side === "left") {
      setCoords({
        top: rect.top + rect.height / 2,
        right: Math.min(window.innerWidth - 12, window.innerWidth - rect.left + 10),
        transform: "translateY(-50%)",
        surfaceBg,
      });
      return;
    }

    const centerX = Math.min(Math.max(125, rect.left + rect.width / 2), window.innerWidth - 125);
    const shouldFlipToBottom = side === "top" && rect.top < 84;
    const shouldFlipToTop = side === "bottom" && window.innerHeight - rect.bottom < 84;

    if ((side === "bottom" && !shouldFlipToTop) || shouldFlipToBottom) {
      setCoords({
        top: rect.bottom + 8,
        left: centerX,
        transform: "translateX(-50%)",
        surfaceBg,
      });
      return;
    }

    setCoords({
      bottom: window.innerHeight - rect.top + 8,
      left: centerX,
      transform: "translateX(-50%)",
      surfaceBg,
    });
  }, [side]);

  useEffect(() => {
    if (!visible || disabled || !content) return;
    updateCoords();
    const handleScroll = () => updateCoords();
    window.addEventListener("scroll", handleScroll, true);
    window.addEventListener("resize", handleScroll);
    return () => {
      window.removeEventListener("scroll", handleScroll, true);
      window.removeEventListener("resize", handleScroll);
    };
  }, [visible, disabled, content, updateCoords]);

  if (disabled || !content) {
    return <>{children}</>;
  }

  const tooltipBubble =
    visible && coords ? (
      <span
        role="tooltip"
        style={{
          backgroundColor: coords.surfaceBg,
          top: coords.top,
          bottom: coords.bottom,
          left: coords.left,
          right: coords.right,
          transform: coords.transform,
        }}
        className="pointer-events-none fixed z-[80] w-max max-w-[240px] rounded-xl border border-white/20 px-3 py-1.5 text-left font-nav-manrope text-[11px] font-medium leading-snug text-white shadow-[0_14px_34px_rgba(0,0,0,0.7)] backdrop-blur-md"
      >
        {content}
      </span>
    ) : null;

  return (
    <span
      ref={anchorRef}
      className={["relative inline-flex items-center", className].filter(Boolean).join(" ")}
      onMouseEnter={() => setVisible(true)}
      onMouseLeave={() => setVisible(false)}
      onFocus={() => setVisible(true)}
      onBlur={() => setVisible(false)}
    >
      {children}
      {typeof document !== "undefined" && tooltipBubble
        ? createPortal(tooltipBubble, document.body)
        : null}
    </span>
  );
}

export interface InfoTooltipProps {
  content: ReactNode;
  side?: "top" | "right" | "bottom" | "left";
  ariaLabel?: string;
}

/**
 * Reusable operational info icon (`ⓘ`) with hover & keyboard-focus explanation tooltip.
 */
export function InfoTooltip({
  content,
  side = "top",
  ariaLabel = "Operational details",
}: InfoTooltipProps) {
  return (
    <Tooltip content={content} side={side}>
      <button
        type="button"
        aria-label={ariaLabel}
        className="inline-flex h-4 w-4 cursor-help items-center justify-center rounded-full text-white/50 transition-colors hover:text-[#fbcfe8] focus-visible:text-[#fbcfe8] focus-visible:outline-none"
      >
        <Info className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </Tooltip>
  );
}
