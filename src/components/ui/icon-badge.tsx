import { type VariantProps, cva } from "class-variance-authority";
import type { LucideIcon } from "lucide-react";
import type { HTMLAttributes, ReactNode } from "react";

const iconBadgeVariants = cva(
  "inline-flex shrink-0 items-center justify-center border transition-colors",
  {
    variants: {
      variant: {
        gold: "border-[#fbcfe8]/45 bg-[#fbcfe8]/15 text-[#fbcfe8]",
        emerald: "border-emerald-400/35 bg-emerald-500/15 text-emerald-300",
        sky: "border-sky-400/35 bg-sky-500/15 text-sky-300",
        amber: "border-amber-400/35 bg-amber-500/15 text-amber-300",
        rose: "border-rose-400/35 bg-rose-500/15 text-rose-300",
        neutral: "border-white/18 bg-white/[0.08] text-white/80",
      },
      size: {
        sm: "h-7 w-7 rounded-full",
        md: "h-9 w-9 rounded-full",
        lg: "h-11 w-11 rounded-2xl",
        xl: "h-14 w-14 rounded-2xl",
      },
    },
    defaultVariants: {
      variant: "gold",
      size: "md",
    },
  },
);

export interface IconBadgeProps
  extends HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof iconBadgeVariants> {
  icon?: LucideIcon;
  children?: ReactNode;
}

/**
 * Reusable high-contrast icon badge container with standardized color variants and sizes.
 */
export function IconBadge({
  icon: Icon,
  variant,
  size,
  className,
  children,
  ...props
}: IconBadgeProps) {
  const iconSizeClass =
    size === "sm"
      ? "h-3.5 w-3.5"
      : size === "lg"
        ? "h-5 w-5"
        : size === "xl"
          ? "h-6 w-6"
          : "h-4 w-4";

  return (
    <span
      className={[iconBadgeVariants({ variant, size }), className].filter(Boolean).join(" ")}
      {...props}
    >
      {Icon ? <Icon className={iconSizeClass} aria-hidden="true" /> : children}
    </span>
  );
}
