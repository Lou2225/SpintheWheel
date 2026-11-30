import { IconBadge, type IconBadgeProps } from "@/components/ui/icon-badge";
import { InfoTooltip } from "@/components/ui/tooltip";
import { type VariantProps, cva } from "class-variance-authority";
import type { LucideIcon } from "lucide-react";
import type { HTMLAttributes, ReactNode } from "react";

const sculptedCardVariants = cva("relative rounded-[24px] border", {
  variants: {
    variant: {
      default:
        "border-white/[0.14] bg-[rgba(8,20,32,0.78)] text-white shadow-[0_10px_32px_rgba(0,0,0,0.22)]",
      elevated:
        "border-white/[0.2] bg-[rgba(8,20,32,0.86)] text-white shadow-[0_14px_40px_rgba(0,0,0,0.28)]",
      gold: "border-[#fbcfe8]/50 bg-[rgba(8,20,32,0.78)] text-white shadow-[0_10px_32px_rgba(0,0,0,0.24)]",
      inset: "border-white/10 bg-black/35 text-white",
    },
    padding: {
      none: "p-0",
      sm: "p-3.5 sm:p-4",
      md: "p-4 sm:p-5",
      lg: "p-5 sm:p-6",
    },
  },
  defaultVariants: {
    variant: "default",
    padding: "md",
  },
});

export interface SculptedCardProps
  extends HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof sculptedCardVariants> {}

/**
 * Reusable Frosted Glass Bento Card modeled after `prompt.md` (`.card` + `.nav.glass` with `28px` border radius and 20px backdrop blur).
 */
export function SculptedCard({
  variant,
  padding,
  className,
  children,
  ...props
}: SculptedCardProps) {
  return (
    <div
      className={[sculptedCardVariants({ variant, padding }), className].filter(Boolean).join(" ")}
      {...props}
    >
      {children}
    </div>
  );
}

export interface SculptedCardHeaderProps {
  icon?: LucideIcon;
  iconVariant?: IconBadgeProps["variant"];
  title: string;
  subtitle?: string;
  tooltip?: string;
  action?: ReactNode;
  className?: string;
}

/**
 * Frosted glass card header bar using `Manrope` and `Inter` typography from `prompt.md`,
 * with reusable `<InfoTooltip />` for operational guidance.
 */
export function SculptedCardHeader({
  icon,
  iconVariant = "gold",
  title,
  subtitle,
  tooltip,
  action,
  className,
}: SculptedCardHeaderProps) {
  return (
    <div
      className={["mb-3.5 flex shrink-0 flex-wrap items-center justify-between gap-2.5", className]
        .filter(Boolean)
        .join(" ")}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        {icon && <IconBadge icon={icon} variant={iconVariant} size="md" />}
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <h2 className="font-nav-manrope truncate text-xs font-bold tracking-wider text-white uppercase">
              {title}
            </h2>
            <InfoTooltip content={tooltip ?? subtitle ?? title} />
          </div>
          {subtitle && <p className="truncate text-[11px] text-white/70">{subtitle}</p>}
        </div>
      </div>

      {action && (
        <div className="flex w-full min-w-0 items-center gap-2 sm:w-auto sm:shrink-0">{action}</div>
      )}
    </div>
  );
}
