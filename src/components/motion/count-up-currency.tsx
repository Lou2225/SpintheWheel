"use client";

import { formatPesos } from "@/lib/format";
import { useReducedMotion } from "@/lib/perf/quality-tier";
import { useEffect, useState } from "react";

interface CountUpCurrencyProps {
  amountPhp: number;
  durationMs?: number;
  className?: string;
}

/**
 * Reusable animated currency counter.
 * Counts up from ₱0 to `amountPhp` with a quartic ease-out tail; honors `useReducedMotion()`.
 */
export function CountUpCurrency({
  amountPhp,
  durationMs = 950,
  className = "",
}: CountUpCurrencyProps) {
  const reducedMotion = useReducedMotion();
  const [displayValue, setDisplayValue] = useState(reducedMotion ? amountPhp : 0);

  useEffect(() => {
    if (reducedMotion) {
      setDisplayValue(amountPhp);
      return;
    }

    let rafId = 0;
    const startTime = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      const easeOutQuart = 1 - (1 - t) ** 4;
      setDisplayValue(Math.round(amountPhp * easeOutQuart));

      if (t < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [amountPhp, durationMs, reducedMotion]);

  return <span className={className}>{formatPesos(displayValue)}</span>;
}
