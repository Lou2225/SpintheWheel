"use client";

import { cn } from "@/lib/utils";

interface BouncingDotsProps {
  /** Dot size preset */
  size?: "sm" | "md";
  /** Optional accessible label when used standalone */
  label?: string;
  className?: string;
}

/**
 * GPU-composited 3-dot staggered bouncing loader (`transform` + `opacity` only),
 * automatically honoring `prefers-reduced-motion` via `.stw-bounce-dot`.
 */
export function BouncingDots({ size = "md", label, className }: BouncingDotsProps) {
  const dotClass = size === "sm" ? "h-1.5 w-1.5" : "h-2 w-2";

  return (
    <span
      className={cn("inline-flex items-center gap-1 align-middle", className)}
      aria-hidden={label ? undefined : true}
    >
      <span
        className={cn("stw-bounce-dot inline-block rounded-full bg-current", dotClass)}
        style={{ animationDelay: "0ms" }}
      />
      <span
        className={cn("stw-bounce-dot inline-block rounded-full bg-current", dotClass)}
        style={{ animationDelay: "150ms" }}
      />
      <span
        className={cn("stw-bounce-dot inline-block rounded-full bg-current", dotClass)}
        style={{ animationDelay: "300ms" }}
      />
      {label && <span className="sr-only">{label}</span>}
    </span>
  );
}
