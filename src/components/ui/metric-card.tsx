import { IconBadge, type IconBadgeProps } from "@/components/ui/icon-badge";
import { SculptedCard } from "@/components/ui/sculpted-card";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export interface MetricCardProps {
  label: string;
  value: ReactNode;
  subtext?: ReactNode;
  icon: LucideIcon;
  accent?: IconBadgeProps["variant"];
  valueColorClass?: string;
  footerProgressPct?: number;
}

/**
 * Reusable executive KPI Metric Card with sculpted bevel surface, `<IconBadge />`,
 * and optional bottom progress bar.
 */
export function MetricCard({
  label,
  value,
  subtext,
  icon,
  accent = "gold",
  valueColorClass = "text-white",
  footerProgressPct,
}: MetricCardProps) {
  return (
    <SculptedCard variant="default" padding="md" className="flex flex-col justify-between">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-xs font-semibold tracking-wide text-white/60">{label}</p>
          <p
            className={`mt-1.5 truncate font-mono text-2xl font-extrabold tracking-tight sm:text-3xl ${valueColorClass}`}
          >
            {value}
          </p>
        </div>

        <IconBadge icon={icon} variant={accent} size="md" />
      </div>

      <div className="mt-3 space-y-2">
        {footerProgressPct !== undefined && (
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-[var(--color-accent-gold)] transition-all duration-500"
              style={{ width: `${Math.min(100, Math.max(0, footerProgressPct))}%` }}
            />
          </div>
        )}

        {subtext && <div className="text-[11px] font-medium text-white/65">{subtext}</div>}
      </div>
    </SculptedCard>
  );
}
