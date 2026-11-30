"use client";

import type { QualityTier } from "@/lib/perf/quality-tier";
import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { Group, Mesh } from "three";

interface StudioDioramaProps {
  accentHex: string;
  qualityTier: QualityTier;
  animate: boolean;
}

/**
 * Studio Classic 3D Diorama:
 * Floating obsidian ring dais with a slowly rotating kinetic gold halo directly beneath the wheel.
 */
export function StudioDiorama({ accentHex, qualityTier, animate }: StudioDioramaProps) {
  const outerRingRef = useRef<Mesh | null>(null);
  const innerRingRef = useRef<Group | null>(null);
  const isRich = qualityTier === "high" || qualityTier === "medium";

  useFrame((_, delta) => {
    if (!animate) {
      return;
    }
    if (outerRingRef.current) {
      outerRingRef.current.rotation.z += delta * 0.22;
    }
    if (innerRingRef.current) {
      innerRingRef.current.rotation.y -= delta * 0.35;
    }
  });

  return (
    <group position={[0, -0.05, 0]}>
      {/* Floating Obsidian Pedestal Disc */}
      <mesh position={[0, -0.18, 0]}>
        <cylinderGeometry args={[1.45, 1.68, 0.22, 48]} />
        <meshStandardMaterial color="#0A101E" metalness={0.85} roughness={0.28} />
      </mesh>

      {/* Luminous Rim Ring */}
      <mesh ref={outerRingRef} position={[0, -0.06, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.48, 0.036, 16, 64]} />
        <meshStandardMaterial
          color={accentHex}
          emissive={accentHex}
          emissiveIntensity={1.1}
          metalness={0.9}
          roughness={0.18}
        />
      </mesh>

      {/* Inner Hovering Energy Halo */}
      {isRich && (
        <group ref={innerRingRef} position={[0, 0.04, 0]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[1.02, 0.018, 12, 48]} />
            <meshStandardMaterial
              color="#FFFFFF"
              emissive={accentHex}
              emissiveIntensity={0.85}
              transparent
              opacity={0.75}
            />
          </mesh>
        </group>
      )}
    </group>
  );
}
