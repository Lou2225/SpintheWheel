"use client";

import type { QualityTier } from "@/lib/perf/quality-tier";
import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { Mesh, MeshBasicMaterial } from "three";

interface WishingPondDioramaProps {
  qualityTier: QualityTier;
  animate: boolean;
}

const LOTUS_SPECS = [
  { id: "lotus-1", x: -1.55, z: 0.42, scale: 0.3, flower: "#F9A8D4" },
  { id: "lotus-2", x: 1.52, z: 0.36, scale: 0.26, flower: "#FDE68A" },
  { id: "lotus-3", x: -1.2, z: -0.95, scale: 0.24, flower: "#F9A8D4" },
  { id: "lotus-4", x: 1.35, z: -0.88, scale: 0.28, flower: "#A7F3D0" },
] as const;

const LANTERN_SPECS = [
  { id: "lantern-l", x: -1.95, z: -0.85 },
  { id: "lantern-r", x: 1.9, z: -0.9 },
] as const;

const BAMBOO_SPECS = [
  { id: "bam-1", x: -2.4, z: -1.45, h: 2.75, tilt: 0.08 },
  { id: "bam-2", x: -2.18, z: -1.62, h: 2.25, tilt: 0.04 },
  { id: "bam-3", x: 2.35, z: -1.45, h: 2.55, tilt: -0.07 },
] as const;

/**
 * Enchanted Wishing Pond 3D Diorama:
 * Carved circular stone wishing well rising out of a moonlit reflective pond with animated
 * expanding concentric water ripples, floating lotus blossoms, stone garden lanterns, and bamboo.
 */
export function WishingPondDiorama({ qualityTier, animate }: WishingPondDioramaProps) {
  const rippleARef = useRef<Mesh | null>(null);
  const rippleAMatRef = useRef<MeshBasicMaterial | null>(null);
  const rippleBRef = useRef<Mesh | null>(null);
  const rippleBMatRef = useRef<MeshBasicMaterial | null>(null);
  const isRich = qualityTier === "high" || qualityTier === "medium";

  useFrame((state) => {
    if (!animate) {
      return;
    }
    const t = state.clock.elapsedTime;
    const p1 = (t * 0.32) % 1;
    const p2 = (t * 0.32 + 0.5) % 1;

    if (rippleARef.current && rippleAMatRef.current) {
      rippleARef.current.scale.setScalar(1 + p1 * 1.15);
      rippleAMatRef.current.opacity = (1 - p1) * 0.45;
    }
    if (rippleBRef.current && rippleBMatRef.current) {
      rippleBRef.current.scale.setScalar(1 + p2 * 1.15);
      rippleBMatRef.current.opacity = (1 - p2) * 0.45;
    }
  });

  return (
    <group position={[0, -0.05, 0]}>
      {/* Moonlit Reflective Pond Basin */}
      <mesh position={[0, -0.26, -0.2]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[2.95, 48]} />
        <meshStandardMaterial
          color="#063740"
          emissive="#0F766E"
          emissiveIntensity={0.22}
          metalness={0.78}
          roughness={0.14}
        />
      </mesh>

      {/* Expanding Concentric Water Ripple Rings */}
      <mesh ref={rippleARef} position={[0, -0.24, -0.05]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.18, 1.24, 48]} />
        <meshBasicMaterial ref={rippleAMatRef} color="#5EEAD4" transparent opacity={0.35} />
      </mesh>
      <mesh ref={rippleBRef} position={[0, -0.24, -0.05]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.18, 1.24, 48]} />
        <meshBasicMaterial ref={rippleBMatRef} color="#99F6E4" transparent opacity={0.35} />
      </mesh>

      {/* Carved Circular Stone Wishing Well Centerpiece */}
      <mesh position={[0, -0.06, 0]}>
        <cylinderGeometry args={[1.16, 1.24, 0.42, 24, 1, true]} />
        <meshStandardMaterial color="#475569" roughness={0.85} metalness={0.1} />
      </mesh>
      <mesh position={[0, 0.14, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.16, 0.12, 12, 32]} />
        <meshStandardMaterial color="#64748B" roughness={0.8} metalness={0.12} />
      </mesh>

      {/* Luminous Golden-Teal Water Core inside the Wishing Well */}
      <mesh position={[0, 0.08, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[1.05, 32]} />
        <meshStandardMaterial
          color="#14B8A6"
          emissive="#2DD4BF"
          emissiveIntensity={1.25}
          metalness={0.4}
          roughness={0.18}
        />
      </mesh>

      {/* Floating Lotus Pads & Glowing Blossoms */}
      {(isRich ? LOTUS_SPECS : LOTUS_SPECS.slice(0, 2)).map((l) => (
        <group key={l.id} position={[l.x, -0.22, l.z]} scale={l.scale}>
          <mesh>
            <cylinderGeometry args={[1, 1, 0.08, 18]} />
            <meshStandardMaterial color="#047857" roughness={0.65} />
          </mesh>
          <mesh position={[0, 0.18, 0]}>
            <octahedronGeometry args={[0.38, 0]} />
            <meshStandardMaterial
              color={l.flower}
              emissive={l.flower}
              emissiveIntensity={0.85}
              roughness={0.3}
            />
          </mesh>
        </group>
      ))}

      {/* Twin Garden Stone Lanterns */}
      {LANTERN_SPECS.map((lan) => (
        <group key={lan.id} position={[lan.x, -0.24, lan.z]}>
          <mesh position={[0, 0.35, 0]}>
            <cylinderGeometry args={[0.1, 0.15, 0.7, 8]} />
            <meshStandardMaterial color="#475569" roughness={0.86} />
          </mesh>
          {/* Warm Glowing Lantern Chamber */}
          <mesh position={[0, 0.82, 0]}>
            <boxGeometry args={[0.26, 0.26, 0.26]} />
            <meshStandardMaterial
              color="#FEF3C7"
              emissive="#FBBF24"
              emissiveIntensity={1.85}
              roughness={0.2}
            />
          </mesh>
          {/* Pagoda Stone Roof */}
          <mesh position={[0, 1.06, 0]}>
            <coneGeometry args={[0.36, 0.24, 6]} />
            <meshStandardMaterial color="#334155" roughness={0.84} />
          </mesh>
        </group>
      ))}

      {/* Bamboo Silhouettes */}
      {isRich &&
        BAMBOO_SPECS.map((b) => (
          <mesh key={b.id} position={[b.x, b.h / 2 - 0.25, b.z]} rotation={[0, 0, b.tilt]}>
            <cylinderGeometry args={[0.045, 0.06, b.h, 8]} />
            <meshStandardMaterial color="#0F4C3A" roughness={0.75} />
          </mesh>
        ))}
    </group>
  );
}
