"use client";

import { useStageDirector } from "@/features/spin/stage-director-context";
import { useQualityTier } from "@/lib/perf/quality-tier";
import { resolveThemePreset } from "@/themes";
import { PerformanceMonitor } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { Bloom, EffectComposer } from "@react-three/postprocessing";
import { useEffect, useState } from "react";
import { PrizeWheelScene } from "./prize-wheel-scene";
import { DioramaEnvironment } from "./sceneries/diorama-environment";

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
 * rendering the active Clash-of-Clans-style 3D architectural diorama + directional
 * scenery particles alongside the 3D prize wheel and tier-adaptive Bloom.
 */
export function PersistentStage({ presetId }: PersistentStageProps) {
  const { activeTheme } = useStageDirector();
  const { tier, reducedMotion, degradeTier } = useQualityTier();
  const [isTabVisible, setIsTabVisible] = useState(true);
  const theme = presetId ? resolveThemePreset(presetId) : activeTheme;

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
  const particleCount = tier === "high" ? 110 : tier === "medium" ? 55 : 22;
  const showDomRisingOrbs = shouldAnimate && theme.scenery.particleBehavior === "rising-orbs";

  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
      {/* Ambient Radial Spotlight Halo behind the 3D Wheel & Diorama */}
      <div
        className="pointer-events-none absolute inset-0 transition-opacity duration-700"
        style={{
          background: `radial-gradient(circle at 38% 48%, ${theme.scenery.spotlightHex}26 0%, rgba(255, 255, 255, 0.04) 36%, transparent 72%)`,
        }}
      />

      {/* Rising Translucent Orbs (Studio Classic only — themed sceneries use 3D SceneryParticles) */}
      {showDomRisingOrbs && (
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
        <DioramaEnvironment
          theme={theme}
          qualityTier={tier}
          animate={shouldAnimate}
          particleCount={particleCount}
        />
        <PrizeWheelScene theme={theme} animate={shouldAnimate} />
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
