"use client";

import { useReducedMotion } from "@/lib/perf/quality-tier";
import { ShieldCheck } from "lucide-react";
import { motion } from "motion/react";

interface AdminPreloaderProps {
  /** Primary status message shown beneath the emblem. */
  label?: string;
  /** Optional secondary technical subtitle. */
  sublabel?: string;
  /** Layout mode: full viewport route preloader or in-canvas workspace card. */
  variant?: "fullscreen" | "panel";
  /** Matches the active Admin Studio backdrop theme. */
  isBlueTheme?: boolean;
}

/**
 * Animated glassmorphic preloader for `/admin` route transitions, session verification,
 * and real-time Supabase workspace hydration. Strictly animates `transform` & `opacity`
 * and honors `prefers-reduced-motion`.
 */
export function AdminPreloader({
  label = "Loading Admin Studio…",
  sublabel = "Connecting to secure organizer workspace",
  variant = "fullscreen",
  isBlueTheme = false,
}: AdminPreloaderProps) {
  const reducedMotion = useReducedMotion();

  const content = (
    <output
      aria-live="polite"
      className="relative z-10 flex w-full max-w-sm flex-col items-center rounded-[28px] border border-white/20 bg-white/[0.08] px-8 py-9 text-center shadow-[0_12px_40px_rgba(0,0,0,0.32),inset_0_0_0_1px_rgba(255,255,255,0.1)] backdrop-blur-xl"
    >
      {/* Concentric Dual-Ring Emblem */}
      <div className="relative mb-5 flex h-16 w-16 items-center justify-center">
        <motion.span
          aria-hidden="true"
          className="absolute inset-0 rounded-full border-2 border-white/15 border-t-[#fbcfe8] border-r-[#fbcfe8]/60"
          animate={reducedMotion ? undefined : { rotate: 360 }}
          transition={
            reducedMotion
              ? undefined
              : { duration: 1.4, repeat: Number.POSITIVE_INFINITY, ease: "linear" }
          }
        />
        <motion.span
          aria-hidden="true"
          className="absolute inset-2 rounded-full border border-white/10 border-b-[#f5b841]"
          animate={reducedMotion ? undefined : { rotate: -360 }}
          transition={
            reducedMotion
              ? undefined
              : { duration: 2.2, repeat: Number.POSITIVE_INFINITY, ease: "linear" }
          }
        />
        <motion.div
          className="flex h-9 w-9 items-center justify-center rounded-full bg-white/12 text-[#fbcfe8] shadow-inner"
          animate={reducedMotion ? undefined : { scale: [1, 1.07, 1], opacity: [0.85, 1, 0.85] }}
          transition={
            reducedMotion
              ? undefined
              : { duration: 1.8, repeat: Number.POSITIVE_INFINITY, ease: "easeInOut" }
          }
        >
          <ShieldCheck className="h-4.5 w-4.5" />
        </motion.div>
      </div>

      <p className="font-nav-manrope text-[10px] font-bold tracking-[0.2em] text-[#fbcfe8] uppercase">
        ADMIN STUDIO
      </p>
      <p className="mt-1.5 font-nav-manrope text-sm font-semibold text-white">{label}</p>
      <p className="mt-1 font-mono-tech text-[11px] text-white/65">{sublabel}</p>

      {/* Smooth Indeterminate Progress Track (transform-only) */}
      <div className="mt-5 h-1.5 w-48 overflow-hidden rounded-full bg-white/12">
        {reducedMotion ? (
          <div className="h-full w-1/2 rounded-full bg-[#fbcfe8]/80" />
        ) : (
          <motion.div
            aria-hidden="true"
            className="h-full w-20 rounded-full bg-gradient-to-r from-[#fbcfe8]/40 via-[#fbcfe8] to-[#f5b841]"
            animate={{ x: ["-100%", "260%"] }}
            transition={{ duration: 1.35, repeat: Number.POSITIVE_INFINITY, ease: "easeInOut" }}
          />
        )}
      </div>
    </output>
  );

  if (variant === "panel") {
    return (
      <div className="flex min-h-[22rem] w-full flex-1 items-center justify-center py-8">
        {content}
      </div>
    );
  }

  return (
    <section
      data-cms-theme={isBlueTheme ? "blue" : "classic"}
      className="prompt-radial-bg relative flex h-dvh w-full flex-col items-center justify-center overflow-hidden px-4 text-white"
    >
      {content}
    </section>
  );
}
