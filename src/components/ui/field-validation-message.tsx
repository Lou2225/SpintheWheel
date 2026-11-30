"use client";

import { MOTION_EASINGS } from "@/lib/motion/tokens";
import { useReducedMotion } from "@/lib/perf/quality-tier";
import { Info } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";

export interface FieldValidationMessageProps {
  /** Unique ID linked to the input's `aria-describedby` attribute */
  id: string;
  /** Polite validation message to render under the field when non-null */
  message?: string | null;
  className?: string;
}

/**
 * Reusable inline field validation message (`GEMINI.md` §7, §9).
 * Appears directly beneath an input field with a calm, non-harsh entrance animation.
 */
export function FieldValidationMessage({
  id,
  message,
  className = "",
}: FieldValidationMessageProps) {
  const reducedMotion = useReducedMotion();

  return (
    <AnimatePresence initial={false} mode="wait">
      {message ? (
        <motion.div
          key={message}
          initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -4, height: 0 }}
          animate={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, height: "auto" }}
          exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -4, height: 0 }}
          transition={{ duration: 0.22, ease: MOTION_EASINGS.OUT_CINEMATIC }}
          className={`overflow-hidden ${className}`}
        >
          <output
            id={id}
            aria-live="polite"
            className="mt-1.5 flex items-center gap-1.5 text-[11px] font-medium leading-tight text-rose-300"
          >
            <Info className="h-3.5 w-3.5 shrink-0 text-rose-400" aria-hidden="true" />
            <span>{message}</span>
          </output>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
