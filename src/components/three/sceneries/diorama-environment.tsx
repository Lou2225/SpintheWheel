"use client";

import { useStageDirector } from "@/features/spin/stage-director-context";
import type { QualityTier } from "@/lib/perf/quality-tier";
import type { ThemePreset } from "@/themes";
import { useFrame, useThree } from "@react-three/fiber";
import { useRef } from "react";
import type { Group, Mesh } from "three";
import { PaintedSceneryBackdrop } from "./painted-scenery-backdrop";
import { SceneryParticles } from "./scenery-particles";
import { StudioDiorama } from "./studio-diorama";

interface DioramaEnvironmentProps {
  theme: ThemePreset;
  qualityTier: QualityTier;
  animate: boolean;
  particleCount: number;
}

/**
 * Hybrid 2.5D/3D Guest Stage Scenery controller:
 * - For themed sceneries (`christmas`, `new-year`, `birthday`, `halloween`, `wishing-pond`):
 *   renders the high-detail wheel-less painted environment inside WebGL with 2.5D pointer parallax,
 *   a glowing 3D pedestal energy ring directly under the floating wheel, and real 3D particles
 *   (snowfall, champagne sparklers, confetti, swirling mist, or golden fireflies) in front.
 * - For `studio-default`: renders the pure 3D floating Studio Classic kinetic dais.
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
  const glowRingRef = useRef<Mesh | null>(null);

  const isDesktop = size.width >= 1024;
  const aspect = size.height > 0 ? size.width / size.height : 1;
  const responsiveScale = isDesktop ? 0.92 : Math.max(0.5, Math.min(0.76, aspect * 1.18));
  const hasPaintedBackdrop = Boolean(theme.scenery.backdropImage);

  useFrame((state, delta) => {
    if (anchorRef.current) {
      let targetX = isDesktop ? -1.2 : 0;
      let targetY = isDesktop ? -1.74 : -1.55 * responsiveScale - 0.14;
      const targetZ = -0.6;

      if (hasPaintedBackdrop) {
        targetX = isDesktop ? -1.16 : 0;
        targetY = isDesktop ? -1.22 : -1.12 * responsiveScale - 0.08;
      }

      if (mode === "confirm") {
        targetX = isDesktop ? -1.24 : 0.12;
      } else if (mode === "wall") {
        targetX = isDesktop ? -1.36 : -0.32;
      } else if (
        mode === "entering" ||
        mode === "ready" ||
        mode === "spinning" ||
        mode === "landed"
      ) {
        targetX = isDesktop ? -1.1 : 0;
        targetY = hasPaintedBackdrop
          ? isDesktop
            ? -1.2
            : -1.06 * responsiveScale - 0.04
          : isDesktop
            ? -1.7
            : -1.48 * responsiveScale - 0.05;
      }

      const lerpSpeed = Math.min(1, delta * 4.5);
      anchorRef.current.position.x += (targetX - anchorRef.current.position.x) * lerpSpeed;
      anchorRef.current.position.y += (targetY - anchorRef.current.position.y) * lerpSpeed;
      anchorRef.current.position.z += (targetZ - anchorRef.current.position.z) * lerpSpeed;
      const nextScale =
        anchorRef.current.scale.x + (responsiveScale - anchorRef.current.scale.x) * lerpSpeed;
      anchorRef.current.scale.setScalar(nextScale);
    }

    if (animate && glowRingRef.current) {
      glowRingRef.current.rotation.z = state.clock.elapsedTime * 0.45;
    }
  });

  const diorama = theme.scenery.diorama;
  const particleColor = theme.scenery.dynamicTimeOfDay
    ? accentHex || theme.scenery.orbColorHex
    : theme.scenery.orbColorHex;

  return (
    <group>
      {/* Full-Bleed Painted Environment Backdrop inside WebGL (for all 5 themed sceneries) */}
      {hasPaintedBackdrop && <PaintedSceneryBackdrop theme={theme} animate={animate} />}

      {/* Directional 3D Atmosphere Particles drifting in front of the scenery */}
      <SceneryParticles
        behavior={theme.scenery.particleBehavior}
        colorHex={particleColor}
        count={particleCount}
        animate={animate}
      />

      {/* Grounded 3D Anchor beneath the Floating Wheel */}
      <group
        ref={anchorRef}
        position={[isDesktop ? -1.16 : 0, isDesktop ? -1.22 : -1.0, -0.6]}
        scale={responsiveScale}
      >
        {diorama === "studio" ? (
          <StudioDiorama
            accentHex={accentHex || theme.tokens.accentGold}
            qualityTier={qualityTier}
            animate={animate}
          />
        ) : (
          /* Subtle luminous 3D levitation halo & upward bounce light tying the 3D wheel into the painted pedestal */
          <group>
            <mesh ref={glowRingRef} rotation={[Math.PI / 2, 0, 0]} position={[0, 0.08, 0.15]}>
              <torusGeometry args={[0.88, 0.022, 12, 48]} />
              <meshStandardMaterial
                color={theme.scenery.spotlightHex}
                emissive={theme.scenery.pointLightHex}
                emissiveIntensity={1.6}
                transparent
                opacity={0.72}
                depthWrite={false}
              />
            </mesh>
            <pointLight
              position={[0, 0.45, 0.5]}
              intensity={qualityTier === "low" ? 3.5 : 6.5}
              distance={5}
              color={theme.scenery.pointLightHex}
            />
          </group>
        )}
      </group>
    </group>
  );
}
