"use client";

import { MOTION_EASINGS } from "@/lib/motion/tokens";
import { useReducedMotion } from "@/lib/perf/quality-tier";
import { motion } from "motion/react";
import type { ReactNode } from "react";

interface Slide3DPanelProps {
  panelKey: string;
  /** Direction of the 3D slide: 1 slides from right with 3D yaw, -1 slides from left */
  direction?: 1 | -1;
  className?: string;
  children: ReactNode;
}

/**
 * Reusable 3D perspective slide transition container (`GEMINI.md` §7, `docs/MOTION.md` §4).
 * Uses `transform` (translateX, scale, rotateY) and `opacity` only — honors `useReducedMotion()`.
 */
export function Slide3DPanel({
  panelKey,
  direction = 1,
  className = "",
  children,
}: Slide3DPanelProps) {
  const reducedMotion = useReducedMotion();

  if (reducedMotion) {
    return (
      <motion.div
        key={panelKey}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        className={className}
      >
        {children}
      </motion.div>
    );
  }

  return (
    <motion.div
      key={panelKey}
      initial={{
        opacity: 0,
        x: direction * 96,
        scale: 0.92,
        rotateY: direction * -22,
      }}
      animate={{
        opacity: 1,
        x: 0,
        scale: 1,
        rotateY: 0,
      }}
      exit={{
        opacity: 0,
        x: direction * -96,
        scale: 0.92,
        rotateY: direction * 22,
      }}
      transition={{
        duration: 0.52,
        ease: MOTION_EASINGS.OUT_CINEMATIC,
      }}
      style={{ transformStyle: "preserve-3d" }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
