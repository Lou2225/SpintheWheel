"use client";

import { useStageDirector } from "@/features/spin/stage-director-context";
import type { QualityTier } from "@/lib/perf/quality-tier";
import type { ThemePreset } from "@/themes";
import { useFrame, useThree } from "@react-three/fiber";
import { useRef } from "react";
import type { Group } from "three";
import { BirthdayDiorama } from "./birthday-diorama";
import { ChristmasDiorama } from "./christmas-diorama";
import { HalloweenDiorama } from "./halloween-diorama";
import { NewYearDiorama } from "./new-year-diorama";
import { SceneryParticles } from "./scenery-particles";
import { StudioDiorama } from "./studio-diorama";
import { WishingPondDiorama } from "./wishing-pond-diorama";

interface DioramaEnvironmentProps {
  theme: ThemePreset;
  qualityTier: QualityTier;
  animate: boolean;
  particleCount: number;
}

/**
 * Clash-of-Clans-style 3D Guest Stage Scenery controller.
 * Anchors the selected procedural 3D architectural diorama directly beneath and around
 * the floating 3D prize wheel across desktop split-stage and mobile portrait layouts.
 */
export function DioramaEnvironment({
  theme,
  qualityTier,
  animate,
  particleCount,
}: DioramaEnvironmentProps) {
  const { mode, accentHex } = useStageDirector();
  const { size } = useThree();
  const anchorRef = useRef<Group | null>(null);

  const isDesktop = size.width >= 1024;
  const aspect = size.height > 0 ? size.width / size.height : 1;
  const responsiveScale = isDesktop ? 0.92 : Math.max(0.5, Math.min(0.76, aspect * 1.18));

  useFrame((_, delta) => {
    if (!anchorRef.current) {
      return;
    }

    let targetX = isDesktop ? -1.2 : 0;
    let targetY = isDesktop ? -1.74 : -1.55 * responsiveScale - 0.14;
    const targetZ = -0.6;

    if (mode === "confirm") {
      targetX = isDesktop ? -1.28 : 0.12;
    } else if (mode === "wall") {
      targetX = isDesktop ? -1.4 : -0.32;
    } else if (
      mode === "entering" ||
      mode === "ready" ||
      mode === "spinning" ||
      mode === "landed"
    ) {
      targetX = isDesktop ? -1.08 : 0;
      targetY = isDesktop ? -1.7 : -1.48 * responsiveScale - 0.05;
    }

    const lerpSpeed = Math.min(1, delta * 4.5);
    anchorRef.current.position.x += (targetX - anchorRef.current.position.x) * lerpSpeed;
    anchorRef.current.position.y += (targetY - anchorRef.current.position.y) * lerpSpeed;
    anchorRef.current.position.z += (targetZ - anchorRef.current.position.z) * lerpSpeed;
    const nextScale =
      anchorRef.current.scale.x + (responsiveScale - anchorRef.current.scale.x) * lerpSpeed;
    anchorRef.current.scale.setScalar(nextScale);
  });

  const diorama = theme.scenery.diorama;
  const particleColor = theme.scenery.dynamicTimeOfDay
    ? accentHex || theme.scenery.orbColorHex
    : theme.scenery.orbColorHex;

  return (
    <group>
      {/* Directional 3D Atmosphere Particles tailored to this Scenery */}
      <SceneryParticles
        behavior={theme.scenery.particleBehavior}
        colorHex={particleColor}
        count={particleCount}
        animate={animate}
      />

      {/* Grounded 3D Architectural Diorama directly beneath the Floating Wheel */}
      <group
        ref={anchorRef}
        position={[isDesktop ? -1.2 : 0, isDesktop ? -1.74 : -1.2, -0.6]}
        scale={responsiveScale}
      >
        {diorama === "studio" && (
          <StudioDiorama
            accentHex={accentHex || theme.tokens.accentGold}
            qualityTier={qualityTier}
            animate={animate}
          />
        )}
        {diorama === "christmas" && (
          <ChristmasDiorama qualityTier={qualityTier} animate={animate} />
        )}
        {diorama === "new-year" && <NewYearDiorama qualityTier={qualityTier} animate={animate} />}
        {diorama === "birthday" && <BirthdayDiorama qualityTier={qualityTier} animate={animate} />}
        {diorama === "halloween" && (
          <HalloweenDiorama qualityTier={qualityTier} animate={animate} />
        )}
        {diorama === "wishing-pond" && (
          <WishingPondDiorama qualityTier={qualityTier} animate={animate} />
        )}
      </group>
    </group>
  );
}
