"use client";

import { useQualityTier } from "@/lib/perf/quality-tier";
import { resolveThemePreset } from "@/themes";
import { PerformanceMonitor } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { Bloom, EffectComposer } from "@react-three/postprocessing";
import { useEffect, useState } from "react";
import { PrizeWheelScene } from "./prize-wheel-scene";

interface PersistentStageProps {
  presetId?: string;
}

const RISING_ORBS = Array.from({ length: 18 }, (_, i) => ({
  id: `rising-orb-${i}`,
  leftPercent: (i * 17 + 7) % 96,
  sizePx: 12 + ((i * 7) % 22),
  durationSec: 5 + ((i * 3) % 6),
  delaySec: (i * 0.65) % 5,
  opacity: 0.16 + (i % 4) * 0.08,
}));

/**
 * Single persistent R3F `<Canvas>` shared across guest scenes (`GEMINI.md` §8),
 * layered at `z-0` above the Time-of-Day morphing radial-gradient background
 * with rising translucent orbs and tier-adaptive Bloom.
 */
export function PersistentStage({ presetId = "studio-default" }: PersistentStageProps) {
  const { tier, reducedMotion, degradeTier } = useQualityTier();
  const [isTabVisible, setIsTabVisible] = useState(true);
  const theme = resolveThemePreset(presetId);

  useEffect(() => {
    const handleVisibilityChange = () => {
      setIsTabVisible(!document.hidden);
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, []);

  const shouldAnimate = isTabVisible && !reducedMotion;
  const enableBloom = (tier === "high" || tier === "medium") && !reducedMotion;
  const dpr: [number, number] = tier === "high" ? [1, 2] : tier === "medium" ? [1, 1.5] : [0.75, 1];
  const particleCount = tier === "high" ? 90 : tier === "medium" ? 45 : 18;

  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
      {/* Ambient Radial Spotlight Halo behind the 3D Wheel */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(circle at 38% 48%, rgba(229, 184, 75, 0.14) 0%, rgba(255, 255, 255, 0.05) 35%, transparent 70%)",
        }}
      />

      {/* Rising Translucent Orbs */}
      {shouldAnimate && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {RISING_ORBS.map((orb) => (
            <span
              key={orb.id}
              style={{
                left: `${orb.leftPercent}%`,
                width: `${orb.sizePx}px`,
                height: `${orb.sizePx}px`,
                bottom: "-40px",
                opacity: orb.opacity,
                animation: `floatUpOrb ${orb.durationSec}s linear ${orb.delaySec}s infinite`,
              }}
              className="absolute rounded-full border border-white/35 bg-gradient-to-tr from-white/10 via-white/25 to-amber-200/40 shadow-[inset_0_0_8px_rgba(255,255,255,0.45)] backdrop-blur-[1px]"
            />
          ))}
        </div>
      )}

      {/* Persistent 3D WebGL Canvas */}
      <Canvas
        dpr={dpr}
        frameloop={shouldAnimate ? "always" : "demand"}
        camera={{ position: [0, 0, 5.4], fov: 42 }}
        gl={{ alpha: true, antialias: tier !== "low", powerPreference: "high-performance" }}
      >
        <PerformanceMonitor onDecline={degradeTier} />
        <PrizeWheelScene theme={theme} animate={shouldAnimate} particleCount={particleCount} />
        {enableBloom && (
          <EffectComposer multisampling={tier === "high" ? 4 : 0}>
            <Bloom
              intensity={tier === "high" ? 0.65 : 0.4}
              luminanceThreshold={0.72}
              luminanceSmoothing={0.3}
              mipmapBlur
            />
          </EffectComposer>
        )}
      </Canvas>
    </div>
  );
}
