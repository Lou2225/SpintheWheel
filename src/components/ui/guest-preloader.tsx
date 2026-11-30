"use client";

/**
 * GuestPreloader — Scene 0: Parol Loader
 *
 * Full-screen overlay that:
 *  1. Draws a parol SVG outline via stroke-dashoffset animation.
 *  2. Lights up 10 capiz panel segments as "progress" fills (0–100%).
 *  3. Shows a "Tap to begin" gate once complete.
 *  4. First tap also unlocks iOS/Android audio (passed via onBegin callback).
 *  5. Honors prefers-reduced-motion (skips to complete instantly).
 *
 * Usage: mount over the stage, unmount when onBegin fires.
 */

import { useReducedMotion } from "@/lib/perf/quality-tier";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";

interface GuestPreloaderProps {
  /** Called when the user taps "Begin" — unmount this component in response. */
  onBegin: () => void;
  /**
   * External progress 0–100.
   * If not provided, an internal timer simulates loading over ~2 seconds.
   */
  progress?: number;
}

// Number of capiz panels on the parol that light up as progress increases.
const PANEL_COUNT = 10;

// Module-level session flag: resets on hard refresh, persists across client-side
// navigation between `/`, `/wall`, and `/s/[code]` so the guest isn't re-gated.
let preloaderDismissedInSession = false;

export function hasPreloaderBeenDismissed(): boolean {
  return preloaderDismissedInSession;
}

export function markPreloaderDismissed(): void {
  preloaderDismissedInSession = true;
}

export function GuestPreloader({ onBegin, progress: externalProgress }: GuestPreloaderProps) {
  const reducedMotion = useReducedMotion();
  const [internalProgress, setInternalProgress] = useState(reducedMotion ? 100 : 0);
  const [isComplete, setIsComplete] = useState(reducedMotion);
  const [hasTapped, setHasTapped] = useState(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Simulate loading progress with an internal ticker if no external progress is given.
  useEffect(() => {
    if (externalProgress !== undefined || reducedMotion) {
      return;
    }
    // Fast ramp: reach 90% in ~1.5s, then slow to 100% once "ready"
    timerRef.current = setInterval(() => {
      setInternalProgress((prev) => {
        if (prev >= 100) {
          if (timerRef.current) clearInterval(timerRef.current);
          return 100;
        }
        // Decelerate toward 90% then stop until we get the "complete" signal.
        const increment = prev < 90 ? 4 : 0.6;
        return Math.min(100, prev + increment);
      });
    }, 60);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [externalProgress, reducedMotion]);

  const progress = externalProgress !== undefined ? externalProgress : internalProgress;

  useEffect(() => {
    if (progress >= 100 && !isComplete) {
      setIsComplete(true);
    }
  }, [progress, isComplete]);

  const handleBegin = useCallback(() => {
    if (!isComplete || hasTapped) return;
    setHasTapped(true);
    markPreloaderDismissed();
    onBegin();
  }, [isComplete, hasTapped, onBegin]);

  // Keyboard enter/space also triggers begin
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") {
        handleBegin();
      }
    },
    [handleBegin],
  );

  const litPanels = Math.round((progress / 100) * PANEL_COUNT);

  return (
    <AnimatePresence>
      {!hasTapped && (
        <motion.div
          key="guest-preloader"
          className="fixed inset-0 z-[200] flex flex-col items-center justify-center"
          style={{ background: "radial-gradient(ellipse at 50% 60%, #1A0A2E 0%, #0A0514 100%)" }}
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.6, ease: [0.7, 0, 0.84, 0] }}
          aria-live="polite"
          aria-label="Loading Spin the Wheel"
        >
          {/* Ambient star field */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
            {STAR_POSITIONS.map((s) => (
              <motion.div
                key={s.id}
                className="absolute rounded-full bg-white"
                style={{ left: `${s.x}%`, top: `${s.y}%`, width: s.r, height: s.r }}
                animate={
                  reducedMotion
                    ? {}
                    : { opacity: [s.baseOpacity, s.baseOpacity * 0.3, s.baseOpacity] }
                }
                transition={{
                  duration: s.dur,
                  repeat: Number.POSITIVE_INFINITY,
                  delay: s.delay,
                  ease: "easeInOut",
                }}
              />
            ))}
          </div>

          {/* Parol SVG */}
          <div className="relative mb-8 flex items-center justify-center">
            <ParolSvg litPanels={litPanels} reducedMotion={reducedMotion} isComplete={isComplete} />

            {/* Pulse ring on complete */}
            {isComplete && !reducedMotion && (
              <motion.div
                className="absolute inset-0 rounded-full border-2 border-[#F5B841]/40"
                initial={{ scale: 0.8, opacity: 0.8 }}
                animate={{ scale: 1.4, opacity: 0 }}
                transition={{ duration: 1.2, repeat: Number.POSITIVE_INFINITY, ease: "easeOut" }}
              />
            )}
          </div>

          {/* Progress counter */}
          {!isComplete && (
            <motion.p className="mb-6 font-mono text-sm tabular-nums text-[#F5B841]/70" aria-hidden>
              {Math.round(progress)}%
            </motion.p>
          )}

          {/* "Tap to begin" CTA */}
          <AnimatePresence>
            {isComplete && (
              <motion.button
                key="begin-cta"
                type="button"
                onClick={handleBegin}
                onKeyDown={handleKeyDown}
                className="group relative mt-2 cursor-pointer rounded-full border border-[#F5B841]/40 bg-[#F5B841]/10 px-8 py-3.5 text-base font-semibold text-[#FAF3E3] backdrop-blur-sm transition-colors hover:bg-[#F5B841]/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5B841]"
                initial={{ opacity: 0, y: 12, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                aria-label="Tap to begin"
              >
                {/* Breathing gold glow */}
                {!reducedMotion && (
                  <motion.span
                    className="pointer-events-none absolute inset-0 rounded-full bg-[#F5B841]/20 blur-md"
                    animate={{ opacity: [0.4, 0.9, 0.4] }}
                    transition={{
                      duration: 2,
                      repeat: Number.POSITIVE_INFINITY,
                      ease: "easeInOut",
                    }}
                    aria-hidden
                  />
                )}
                <span className="relative">✨ Tap to Begin</span>
              </motion.button>
            )}
          </AnimatePresence>

          {/* Loading label */}
          {!isComplete && (
            <motion.p
              className="mt-4 text-xs text-[#FAF3E3]/40"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.4 }}
            >
              Setting up your experience…
            </motion.p>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ─── Parol SVG Component ──────────────────────────────────────────────────────

interface ParolSvgProps {
  litPanels: number;
  reducedMotion: boolean;
  isComplete: boolean;
}

function ParolSvg({ litPanels, reducedMotion, isComplete }: ParolSvgProps) {
  // The outline path total length. We use a ref to get the actual length.
  const outlineRef = useRef<SVGPathElement>(null);
  const [pathLength, setPathLength] = useState(0);

  useEffect(() => {
    if (outlineRef.current) {
      setPathLength(outlineRef.current.getTotalLength());
    }
  }, []);

  // Progress fraction for stroke-dashoffset (draws the path from start)
  // We animate from dashoffset=pathLength (hidden) down to 0 (fully drawn).
  const drawProgress = reducedMotion ? 1 : Math.min(1, litPanels / PANEL_COUNT);

  return (
    <svg
      viewBox="0 0 200 220"
      width={180}
      height={198}
      aria-hidden="true"
      role="presentation"
      className="drop-shadow-[0_0_24px_rgba(245,184,65,0.35)]"
    >
      {/* Defs: radial glow gradient for lit panels */}
      <defs>
        <radialGradient id="panelGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFD580" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#F5B841" stopOpacity="0.5" />
        </radialGradient>
        <radialGradient id="panelDim" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#2A1A5E" stopOpacity="0.7" />
          <stop offset="100%" stopColor="#1A0A2E" stopOpacity="0.5" />
        </radialGradient>
        <filter id="glow">
          <feGaussianBlur stdDeviation="2.5" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* ── 8 Capiz Panel Pairs (top 4 + bottom 4) on the star arms ── */}
      {PAROL_PANELS.map((panel, i) => {
        const isLit = i < litPanels;
        return (
          <motion.ellipse
            key={panel.id}
            cx={panel.cx}
            cy={panel.cy}
            rx={panel.rx}
            ry={panel.ry}
            transform={`rotate(${panel.rotate} ${panel.cx} ${panel.cy})`}
            fill={isLit ? "url(#panelGlow)" : "url(#panelDim)"}
            stroke={isLit ? "#F5B841" : "#2A1A5E"}
            strokeWidth={0.8}
            filter={isLit ? "url(#glow)" : undefined}
            animate={reducedMotion ? {} : isLit && isComplete ? { opacity: [0.85, 1, 0.85] } : {}}
            transition={{ duration: 1.8, repeat: Number.POSITIVE_INFINITY, ease: "easeInOut" }}
          />
        );
      })}

      {/* ── Parol outline: drawn via stroke-dashoffset ── */}
      <path
        ref={outlineRef}
        d={PAROL_OUTLINE_PATH}
        fill="none"
        stroke="#F5B841"
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
        style={
          pathLength > 0
            ? {
                strokeDasharray: pathLength,
                strokeDashoffset: pathLength * (1 - drawProgress),
                transition: reducedMotion ? "none" : "stroke-dashoffset 1.8s ease-out",
              }
            : { opacity: 0 }
        }
      />

      {/* ── Star points (lit gold on complete) ── */}
      {PAROL_STAR_TIPS.map((tip) => (
        <motion.circle
          key={tip.id}
          cx={tip.cx}
          cy={tip.cy}
          r={tip.r}
          fill={isComplete ? "#F5B841" : "#2A1A5E"}
          filter={isComplete ? "url(#glow)" : undefined}
          animate={reducedMotion || !isComplete ? {} : { r: [tip.r, tip.r * 1.4, tip.r] }}
          transition={{
            duration: 2,
            repeat: Number.POSITIVE_INFINITY,
            ease: "easeInOut",
            delay: tip.delay,
          }}
        />
      ))}

      {/* ── Center gem ── */}
      <motion.circle
        cx={100}
        cy={100}
        r={9}
        fill={isComplete ? "#F5B841" : "#2A1A5E"}
        stroke="#F5B841"
        strokeWidth={1.2}
        filter={isComplete ? "url(#glow)" : undefined}
        animate={reducedMotion || !isComplete ? {} : { r: [9, 11, 9] }}
        transition={{ duration: 1.6, repeat: Number.POSITIVE_INFINITY, ease: "easeInOut" }}
      />

      {/* ── Hanging string tassels ── */}
      <line
        x1="88"
        y1="175"
        x2="80"
        y2="210"
        stroke="#F5B841"
        strokeWidth={1}
        strokeOpacity={0.5}
      />
      <line
        x1="100"
        y1="175"
        x2="100"
        y2="215"
        stroke="#F5B841"
        strokeWidth={1}
        strokeOpacity={0.5}
      />
      <line
        x1="112"
        y1="175"
        x2="120"
        y2="210"
        stroke="#F5B841"
        strokeWidth={1}
        strokeOpacity={0.5}
      />
      <circle cx={80} cy={212} r={2.5} fill="#F5B841" fillOpacity={0.7} />
      <circle cx={100} cy={217} r={2.5} fill="#F5B841" fillOpacity={0.7} />
      <circle cx={120} cy={212} r={2.5} fill="#F5B841" fillOpacity={0.7} />
    </svg>
  );
}

// ─── Static data ──────────────────────────────────────────────────────────────

/**
 * Simplified 8-point parol (Christmas lantern) outline path.
 * Drawn as a star with rounded arms converging to a central ring.
 */
const PAROL_OUTLINE_PATH = [
  // Top arm
  "M100,10 L111,70",
  // Top-right arm
  "L155,30 L120,80",
  // Right arm
  "L185,100 L130,105",
  // Bottom-right arm
  "L155,170 L115,120",
  // Bottom
  "L100,175 L85,120",
  // Bottom-left arm
  "L45,170 L80,105",
  // Left arm
  "L15,100 L70,80",
  // Top-left arm
  "L45,30 L89,70 Z",
  // Inner ring
  "M100,70 m-18,0 a18,18 0 1,0 36,0 a18,18 0 1,0 -36,0",
].join(" ");

/** 10 capiz panel ellipses positioned along the star arms. */
const PAROL_PANELS = [
  { id: "p0", cx: 100, cy: 36, rx: 7, ry: 24, rotate: 0 },
  { id: "p1", cx: 136, cy: 52, rx: 7, ry: 20, rotate: 45 },
  { id: "p2", cx: 158, cy: 100, rx: 24, ry: 7, rotate: 0 },
  { id: "p3", cx: 136, cy: 148, rx: 7, ry: 20, rotate: -45 },
  { id: "p4", cx: 100, cy: 160, rx: 7, ry: 18, rotate: 0 },
  { id: "p5", cx: 64, cy: 148, rx: 7, ry: 20, rotate: 45 },
  { id: "p6", cx: 42, cy: 100, rx: 24, ry: 7, rotate: 0 },
  { id: "p7", cx: 64, cy: 52, rx: 7, ry: 20, rotate: -45 },
  { id: "p8", cx: 115, cy: 70, rx: 6, ry: 14, rotate: 30 },
  { id: "p9", cx: 85, cy: 70, rx: 6, ry: 14, rotate: -30 },
];

/** Star tip dots at the 8 arm ends. */
const PAROL_STAR_TIPS = [
  { id: "t0", cx: 100, cy: 10, r: 4, delay: 0 },
  { id: "t1", cx: 155, cy: 30, r: 3.5, delay: 0.2 },
  { id: "t2", cx: 185, cy: 100, r: 4, delay: 0.4 },
  { id: "t3", cx: 155, cy: 170, r: 3.5, delay: 0.6 },
  { id: "t4", cx: 100, cy: 175, r: 4, delay: 0.8 },
  { id: "t5", cx: 45, cy: 170, r: 3.5, delay: 1.0 },
  { id: "t6", cx: 15, cy: 100, r: 4, delay: 1.2 },
  { id: "t7", cx: 45, cy: 30, r: 3.5, delay: 1.4 },
];

/** Randomly placed dim stars for the ambient background. */
const STAR_POSITIONS = Array.from({ length: 40 }, (_, i) => ({
  id: `star-${i}`,
  x: (((i * 73 + 11) % 97) / 97) * 100,
  y: (((i * 41 + 7) % 83) / 83) * 100,
  r: i % 5 === 0 ? 2 : i % 3 === 0 ? 1.5 : 1,
  baseOpacity: i % 4 === 0 ? 0.6 : 0.3,
  dur: 2 + (i % 4),
  delay: (i * 0.17) % 3,
}));
