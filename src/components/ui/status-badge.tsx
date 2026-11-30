import { type VariantProps, cva } from "class-variance-authority";
import type { HTMLAttributes, ReactNode } from "react";

const statusBadgeVariants = cva(
  "inline-flex shrink-0 items-center gap-1.5 rounded-full border font-mono-tech font-bold tracking-wider uppercase",
  {
    variants: {
      variant: {
        success: "border-emerald-400/40 bg-emerald-500/15 text-emerald-300",
        warning: "border-amber-400/40 bg-amber-500/15 text-amber-300",
        danger: "border-rose-400/40 bg-rose-500/15 text-rose-300",
        info: "border-sky-400/40 bg-sky-500/15 text-sky-300",
        gold: "border-[#fbcfe8]/45 bg-[#fbcfe8]/15 text-[#fbcfe8]",
        neutral: "border-white/15 bg-white/[0.08] text-white/80",
      },
      size: {
        sm: "px-2.5 py-0.5 text-[10px]",
        md: "px-3 py-1 text-[11px]",
        control: "h-9 px-3.5 text-xs",
      },
    },
    defaultVariants: {
      variant: "neutral",
      size: "sm",
    },
  },
);

export interface StatusBadgeProps
  extends HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof statusBadgeVariants> {
  dot?: boolean;
  children: ReactNode;
}

/**
 * Reusable high-contrast status indicator pill with optional colored status dot.
 */
export function StatusBadge({
  variant,
  size,
  dot = false,
  className,
  children,
  ...props
}: StatusBadgeProps) {
  const dotColor =
    variant === "success"
      ? "bg-emerald-400"
      : variant === "warning"
        ? "bg-amber-400"
        : variant === "danger"
          ? "bg-rose-400"
          : variant === "info"
            ? "bg-sky-400"
            : variant === "gold"
              ? "bg-[#fbcfe8]"
              : "bg-white/65";

  return (
    <span
      className={[statusBadgeVariants({ variant, size }), className].filter(Boolean).join(" ")}
      {...props}
    >
      {dot && <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dotColor}`} />}
      <span>{children}</span>
    </span>
  );
}
