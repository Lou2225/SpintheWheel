"use client";

import { BouncingDots } from "@/components/ui/bouncing-dots";
import { cn } from "@/lib/utils";
import { Slot } from "@radix-ui/react-slot";
import { type VariantProps, cva } from "class-variance-authority";
import type { ButtonHTMLAttributes, Ref } from "react";

/**
 * Theme-agnostic button variants using CSS design tokens (`GEMINI.md` §7).
 * Uses `min-w-0 max-w-full overflow-hidden` and responsive horizontal padding so side-by-side
 * buttons on 360px mobile screens never overflow their parent card.
 */
export const buttonVariants = cva(
  "inline-flex min-w-0 max-w-full cursor-pointer items-center justify-center gap-1.5 overflow-hidden text-ellipsis whitespace-nowrap transition-all duration-150 select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent-gold)] active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        primary:
          "bg-[var(--color-accent-gold)] font-extrabold text-[var(--color-surface-base)] shadow-lg hover:brightness-105",
        secondary:
          "border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)]/60 font-semibold text-[var(--color-text-primary)] backdrop-blur-md hover:border-[var(--color-accent-gold)]/55",
        pill: "rounded-full border border-[var(--color-border-subtle)] bg-[var(--color-surface-glass)] font-semibold text-[var(--color-text-primary)] backdrop-blur-md hover:border-[var(--color-accent-gold)]/60",
        accentPill:
          "rounded-full border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)]/55 font-semibold text-[var(--color-accent-gold)] backdrop-blur-md hover:border-[var(--color-accent-gold)]/65",
        cmsPrimary:
          "font-nav-manrope rounded-full bg-[#fbcfe8] font-bold text-[#011d17] shadow-[0_6px_20px_rgba(251,207,232,0.22)] hover:bg-[#f9a8d4]",
        cmsPill:
          "font-nav-manrope rounded-full border border-white/20 bg-white/[0.08] font-semibold text-white hover:border-[#fbcfe8] hover:bg-white/[0.15]",
        dangerPill:
          "font-nav-manrope rounded-full border border-rose-400/35 bg-rose-500/14 font-semibold text-rose-300 hover:border-rose-400 hover:bg-rose-500/24",
      },
      size: {
        lg: "h-11 rounded-xl px-3 text-xs sm:px-5 sm:text-sm",
        md: "h-10 rounded-xl px-3.5 text-xs",
        sm: "h-9 px-3.5 text-xs",
        icon: "h-9 w-9 shrink-0 rounded-full p-0",
      },
      fullWidth: {
        true: "w-full",
        false: "",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "lg",
      fullWidth: false,
    },
  },
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  /** Render as child element via Radix Slot (e.g. wrapping Next.js `<Link>`) */
  asChild?: boolean;
  /** Shows animated bouncing dots, disables interactions, and marks `aria-busy="true"` */
  loading?: boolean;
  ref?: Ref<HTMLButtonElement>;
}

/**
 * Reusable Button primitive (`src/components/ui/button.tsx`) with standardized sizing,
 * variants, and built-in `<BouncingDots />` loading feedback.
 */
export function Button({
  className,
  variant,
  size,
  fullWidth,
  asChild = false,
  loading = false,
  disabled,
  type = "button",
  children,
  ref,
  ...props
}: ButtonProps) {
  if (asChild) {
    return (
      <Slot
        ref={ref}
        className={cn(buttonVariants({ variant, size, fullWidth }), className)}
        {...props}
      >
        {children}
      </Slot>
    );
  }

  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(buttonVariants({ variant, size, fullWidth }), className)}
      {...props}
    >
      {loading ? (
        <>
          <span className="truncate">{children}</span>
          <BouncingDots size={size === "sm" ? "sm" : "md"} className="shrink-0" />
        </>
      ) : (
        children
      )}
    </button>
  );
}
