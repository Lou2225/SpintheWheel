"use client";

import { useReducedMotion } from "@/lib/perf/quality-tier";
import { Compass } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";

interface GuestPreloaderProps {
  /** Called once the curtain reveal finishes — unmount this component in response. */
  onBegin: () => void;
  /**
   * Optional external loading progress (0–100).
   * When omitted, an internal ticker smoothly advances from 0% to 100%.
   */
  progress?: number;
  /** Primary status message shown beneath the emblem. */
  label?: string;
  /** Secondary technical subtitle. */
  sublabel?: string;
}

// Module-level session flag: resets on hard refresh, persists across client-side
// navigation between `/`, `/wall`, and `/s/[code]` so the guest isn't re-gated.
let preloaderDismissedInSession = false;

export function hasPreloaderBeenDismissed(): boolean {
  return preloaderDismissedInSession;
}

export function markPreloaderDismissed(): void {
  preloaderDismissedInSession = true;
}

/**
 * Glassmorphic guest preloader matching the Admin Studio `AdminPreloader` UI,
 * with a live percentage readout and a split-curtain reveal into the 3D stage.
 * Strictly animates `transform` & `opacity` and honors `prefers-reduced-motion`.
 */
export function GuestPreloader({
  onBegin,
  progress: externalProgress,
  label = "Preparing 3D Stage…",
  sublabel = "Loading prize wheel, lighting & audio",
}: GuestPreloaderProps) {
  const reducedMotion = useReducedMotion();
  const [internalProgress, setInternalProgress] = useState(reducedMotion ? 100 : 0);
  const [phase, setPhase] = useState<"loading" | "revealing" | "done">("loading");
  const onBeginRef = useRef(onBegin);
  onBeginRef.current = onBegin;

  // Smoothly advance internal progress 0 -> 100% when no external progress is passed
  useEffect(() => {
    if (externalProgress !== undefined || reducedMotion) {
      return;
    }

    const start = performance.now();
    const durationMs = 1550;
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / durationMs);
      // Ease-out cubic for natural loading feel
      const eased = 1 - (1 - t) ** 3;
      const pct = Math.min(100, Math.round(eased * 100));
      setInternalProgress(pct);
      if (t < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [externalProgress, reducedMotion]);

  const progress = Math.min(
    100,
    Math.max(0, Math.round(externalProgress !== undefined ? externalProgress : internalProgress)),
  );

  // Trigger curtain reveal automatically when loading hits 100%
  useEffect(() => {
    if (progress < 100 || phase !== "loading") {
      return;
    }

    const holdTimer = window.setTimeout(
      () => {
        setPhase("revealing");
      },
      reducedMotion ? 60 : 180,
    );

    return () => window.clearTimeout(holdTimer);
  }, [progress, phase, reducedMotion]);

  // Complete and unmount after the curtain reveal finishes
  useEffect(() => {
    if (phase !== "revealing") {
      return;
    }

    const revealMs = reducedMotion ? 280 : 820;
    const doneTimer = window.setTimeout(() => {
      markPreloaderDismissed();
      setPhase("done");
      onBeginRef.current();
    }, revealMs);

    return () => window.clearTimeout(doneTimer);
  }, [phase, reducedMotion]);

  if (phase === "done") {
    return null;
  }

  const isRevealing = phase === "revealing";

  return (
    <div
      className={`fixed inset-0 z-[200] flex items-center justify-center overflow-hidden px-4 text-white ${
        isRevealing ? "pointer-events-none" : ""
      }`}
      aria-live="polite"
      aria-label="Loading Spin the Wheel"
    >
      {/* Split Curtain Panels (slide apart on reveal, fade on reduced-motion) */}
      <motion.div
        aria-hidden="true"
        className="absolute inset-y-0 left-0 w-1/2 border-r border-[#f5b841]/25 bg-[radial-gradient(circle_at_100%_45%,rgba(30,41,59,0.96)_0%,rgba(9,13,22,0.99)_75%)] shadow-[8px_0_32px_rgba(0,0,0,0.65)]"
        initial={{ x: "0%", opacity: 1 }}
        animate={
          isRevealing ? (reducedMotion ? { opacity: 0 } : { x: "-100%" }) : { x: "0%", opacity: 1 }
        }
        transition={{ duration: reducedMotion ? 0.25 : 0.78, ease: [0.16, 1, 0.3, 1] }}
      />
      <motion.div
        aria-hidden="true"
        className="absolute inset-y-0 right-0 w-1/2 border-l border-[#f5b841]/25 bg-[radial-gradient(circle_at_0%_45%,rgba(30,41,59,0.96)_0%,rgba(9,13,22,0.99)_75%)] shadow-[-8px_0_32px_rgba(0,0,0,0.65)]"
        initial={{ x: "0%", opacity: 1 }}
        animate={
          isRevealing ? (reducedMotion ? { opacity: 0 } : { x: "100%" }) : { x: "0%", opacity: 1 }
        }
        transition={{ duration: reducedMotion ? 0.25 : 0.78, ease: [0.16, 1, 0.3, 1] }}
      />

      {/* Glassmorphic Preloader Card (matching AdminPreloader UI) */}
      <AnimatePresence>
        {!isRevealing && (
          <motion.output
            key="guest-preloader-card"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.94 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 flex w-full max-w-sm flex-col items-center rounded-[28px] border border-white/20 bg-white/[0.08] px-8 py-9 text-center shadow-[0_12px_40px_rgba(0,0,0,0.32),inset_0_0_0_1px_rgba(255,255,255,0.1)] backdrop-blur-xl"
          >
            {/* Concentric Dual-Ring Emblem */}
            <div className="relative mb-5 flex h-16 w-16 items-center justify-center">
              <motion.span
                aria-hidden="true"
                className="absolute inset-0 rounded-full border-2 border-white/15 border-t-[#f5b841] border-r-[#f5b841]/60"
                animate={reducedMotion ? undefined : { rotate: 360 }}
                transition={
                  reducedMotion
                    ? undefined
                    : { duration: 1.4, repeat: Number.POSITIVE_INFINITY, ease: "linear" }
                }
              />
              <motion.span
                aria-hidden="true"
                className="absolute inset-2 rounded-full border border-white/10 border-b-[#fbcfe8]"
                animate={reducedMotion ? undefined : { rotate: -360 }}
                transition={
                  reducedMotion
                    ? undefined
                    : { duration: 2.2, repeat: Number.POSITIVE_INFINITY, ease: "linear" }
                }
              />
              <motion.div
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/12 text-[#f5b841] shadow-inner"
                animate={
                  reducedMotion ? undefined : { scale: [1, 1.07, 1], opacity: [0.85, 1, 0.85] }
                }
                transition={
                  reducedMotion
                    ? undefined
                    : { duration: 1.8, repeat: Number.POSITIVE_INFINITY, ease: "easeInOut" }
                }
              >
                <Compass className="h-4.5 w-4.5" aria-hidden="true" />
              </motion.div>
            </div>

            <p className="font-nav-manrope text-[10px] font-bold tracking-[0.2em] text-[#f5b841] uppercase">
              SPIN THE WHEEL
            </p>
            <p className="mt-1.5 font-nav-manrope text-sm font-semibold text-white">{label}</p>
            <p className="mt-1 font-mono-tech text-[11px] text-white/65">{sublabel}</p>

            {/* Determinate Progress Bar (transform scaleX only) + Percentage */}
            <div className="mt-5 flex w-52 items-center gap-3">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/12">
                <div
                  aria-hidden="true"
                  className="h-full w-full origin-left rounded-full bg-gradient-to-r from-[#f5b841]/60 via-[#f5b841] to-[#fbcfe8] transition-transform duration-100 ease-out"
                  style={{ transform: `scaleX(${progress / 100})` }}
                />
              </div>
              <span className="w-10 text-right font-mono-tech text-xs font-bold tabular-nums text-[#f5b841]">
                {progress}%
              </span>
            </div>
          </motion.output>
        )}
      </AnimatePresence>
    </div>
  );
}
