"use client";

import type { QualityTier } from "@/lib/perf/quality-tier";
import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { Group } from "three";

interface BirthdayDioramaProps {
  qualityTier: QualityTier;
  animate: boolean;
}

const BALLOONS_LEFT = [
  { id: "bl-1", x: -0.22, y: 1.95, z: 0.05, color: "#EC4899", scale: 0.28 },
  { id: "bl-2", x: 0.16, y: 2.25, z: -0.1, color: "#22D3EE", scale: 0.25 },
  { id: "bl-3", x: -0.05, y: 2.52, z: 0.08, color: "#FBBF24", scale: 0.26 },
] as const;

const BALLOONS_RIGHT = [
  { id: "br-1", x: 0.18, y: 1.85, z: 0.05, color: "#A855F7", scale: 0.27 },
  { id: "br-2", x: -0.18, y: 2.18, z: -0.08, color: "#F43F5E", scale: 0.24 },
  { id: "br-3", x: 0.02, y: 2.45, z: 0.06, color: "#34D399", scale: 0.25 },
] as const;

const STAGE_GIFTS = [
  { id: "bgift-1", x: -1.32, y: 0.12, z: 0.25, size: 0.42, box: "#EC4899", ribbon: "#FEF08A" },
  { id: "bgift-2", x: -0.88, y: 0.04, z: 0.5, size: 0.28, box: "#06B6D4", ribbon: "#FFFFFF" },
  { id: "bgift-3", x: 1.28, y: 0.09, z: 0.24, size: 0.36, box: "#8B5CF6", ribbon: "#FBBF24" },
] as const;

/**
 * Birthday — Carnival Stage 3D Diorama:
 * Tiered celebration podium with glowing pastel frosting halo, giant wrapped gift boxes,
 * and bobbing tethered balloon bouquets framing the floating prize wheel.
 */
export function BirthdayDiorama({ qualityTier, animate }: BirthdayDioramaProps) {
  const leftClusterRef = useRef<Group | null>(null);
  const rightClusterRef = useRef<Group | null>(null);
  const isRich = qualityTier === "high" || qualityTier === "medium";

  useFrame((state) => {
    if (!animate) {
      return;
    }
    const t = state.clock.elapsedTime;
    if (leftClusterRef.current) {
      leftClusterRef.current.position.y = Math.sin(t * 1.4) * 0.1;
      leftClusterRef.current.rotation.z = Math.sin(t * 0.9) * 0.05;
    }
    if (rightClusterRef.current) {
      rightClusterRef.current.position.y = Math.sin(t * 1.4 + 1.5) * 0.1;
      rightClusterRef.current.rotation.z = Math.cos(t * 0.85) * 0.05;
    }
  });

  return (
    <group position={[0, -0.05, 0]}>
      {/* Lower Carnival Tier */}
      <mesh position={[0, -0.32, -0.15]}>
        <cylinderGeometry args={[2.3, 2.55, 0.3, 40]} />
        <meshStandardMaterial color="#3B0764" metalness={0.35} roughness={0.45} />
      </mesh>

      {/* Upper Cake-Like Frosted Stage Tier */}
      <mesh position={[0, -0.08, 0]}>
        <cylinderGeometry args={[1.45, 1.56, 0.22, 40]} />
        <meshStandardMaterial color="#581C87" metalness={0.3} roughness={0.38} />
      </mesh>

      {/* Glowing Rose-Gold Frosting Rim */}
      <mesh position={[0, 0.04, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.46, 0.052, 16, 48]} />
        <meshStandardMaterial
          color="#F472B6"
          emissive="#EC4899"
          emissiveIntensity={1.15}
          metalness={0.6}
          roughness={0.22}
        />
      </mesh>

      {/* Giant Wrapped Birthday Gifts */}
      {STAGE_GIFTS.map((g) => (
        <group key={g.id} position={[g.x, g.y, g.z]} rotation={[0, 0.42, 0]}>
          <mesh>
            <boxGeometry args={[g.size, g.size, g.size]} />
            <meshStandardMaterial color={g.box} roughness={0.32} metalness={0.18} />
          </mesh>
          <mesh>
            <boxGeometry args={[g.size + 0.02, g.size + 0.02, g.size * 0.22]} />
            <meshStandardMaterial color={g.ribbon} emissive={g.ribbon} emissiveIntensity={0.25} />
          </mesh>
          <mesh>
            <boxGeometry args={[g.size * 0.22, g.size + 0.02, g.size + 0.02]} />
            <meshStandardMaterial color={g.ribbon} emissive={g.ribbon} emissiveIntensity={0.25} />
          </mesh>
        </group>
      ))}

      {/* Left Tethered Balloon Bouquet */}
      <group ref={leftClusterRef} position={[-1.92, 0, -0.65]}>
        {BALLOONS_LEFT.map((b) => (
          <group key={b.id}>
            <mesh position={[b.x * 0.5, b.y * 0.5, b.z * 0.5]}>
              <cylinderGeometry args={[0.008, 0.008, b.y, 6]} />
              <meshBasicMaterial color="#FBCFE8" transparent opacity={0.55} />
            </mesh>
            <mesh position={[b.x, b.y, b.z]} scale={[b.scale, b.scale * 1.18, b.scale]}>
              <sphereGeometry args={[1, 20, 20]} />
              <meshStandardMaterial
                color={b.color}
                emissive={b.color}
                emissiveIntensity={0.28}
                metalness={0.25}
                roughness={0.18}
              />
            </mesh>
          </group>
        ))}
      </group>

      {/* Right Tethered Balloon Bouquet */}
      {isRich && (
        <group ref={rightClusterRef} position={[1.88, 0, -0.7]}>
          {BALLOONS_RIGHT.map((b) => (
            <group key={b.id}>
              <mesh position={[b.x * 0.5, b.y * 0.5, b.z * 0.5]}>
                <cylinderGeometry args={[0.008, 0.008, b.y, 6]} />
                <meshBasicMaterial color="#FBCFE8" transparent opacity={0.55} />
              </mesh>
              <mesh position={[b.x, b.y, b.z]} scale={[b.scale, b.scale * 1.18, b.scale]}>
                <sphereGeometry args={[1, 20, 20]} />
                <meshStandardMaterial
                  color={b.color}
                  emissive={b.color}
                  emissiveIntensity={0.28}
                  metalness={0.25}
                  roughness={0.18}
                />
              </mesh>
            </group>
          ))}
        </group>
      )}
    </group>
  );
}
