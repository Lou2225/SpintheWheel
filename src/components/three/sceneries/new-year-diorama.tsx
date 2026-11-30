"use client";

import type { QualityTier } from "@/lib/perf/quality-tier";
import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { Group, Mesh } from "three";

interface NewYearDioramaProps {
  qualityTier: QualityTier;
  animate: boolean;
}

const SKYLINE_TOWERS = [
  { id: "tower-1", x: -2.45, z: -2.15, w: 0.44, h: 2.35, color: "#1E1B4B", window: "#FDE68A" },
  { id: "tower-2", x: -1.85, z: -2.45, w: 0.52, h: 3.15, color: "#172554", window: "#38BDF8" },
  { id: "tower-3", x: -1.15, z: -2.65, w: 0.42, h: 2.6, color: "#1E1B4B", window: "#FDE68A" },
  { id: "tower-4", x: 1.25, z: -2.55, w: 0.48, h: 2.85, color: "#1E1B4B", window: "#FDE68A" },
  { id: "tower-5", x: 1.9, z: -2.25, w: 0.54, h: 3.35, color: "#172554", window: "#C084FC" },
  { id: "tower-6", x: 2.52, z: -2.05, w: 0.42, h: 2.15, color: "#1E1B4B", window: "#FDE68A" },
] as const;

const FIREWORK_SPOKES = [0, 1, 2, 3, 4, 5, 6, 7] as const;

function FireworkStarburst({
  position,
  color,
  scale = 1,
}: {
  position: [number, number, number];
  color: string;
  scale?: number;
}) {
  return (
    <group position={position} scale={scale}>
      {FIREWORK_SPOKES.map((idx) => {
        const angle = (idx / 8) * Math.PI * 2;
        return (
          <mesh
            key={`spoke-${idx}`}
            position={[Math.cos(angle) * 0.22, Math.sin(angle) * 0.22, 0]}
            rotation={[0, 0, angle + Math.PI / 2]}
          >
            <cylinderGeometry args={[0.01, 0.024, 0.42, 6]} />
            <meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.9} />
          </mesh>
        );
      })}
      <mesh>
        <sphereGeometry args={[0.06, 10, 10]} />
        <meshStandardMaterial color="#FFFFFF" emissive={color} emissiveIntensity={2.2} />
      </mesh>
    </group>
  );
}

/**
 * New Year — Rooftop Skydeck 3D Diorama:
 * Obsidian & gold rooftop terrace deck directly below the wheel with counter-rotating
 * champagne light rings, illuminated city skyline monolith towers, searchlight beams, and 3D firework bursts.
 */
export function NewYearDiorama({ qualityTier, animate }: NewYearDioramaProps) {
  const outerRingRef = useRef<Mesh | null>(null);
  const burstARef = useRef<Group | null>(null);
  const burstBRef = useRef<Group | null>(null);
  const isRich = qualityTier === "high" || qualityTier === "medium";

  useFrame((state, delta) => {
    if (!animate) {
      return;
    }
    const t = state.clock.elapsedTime;
    if (outerRingRef.current) {
      outerRingRef.current.rotation.z += delta * 0.4;
    }
    if (burstARef.current) {
      const pulseA = 0.65 + 0.42 * Math.sin(t * 2.1);
      burstARef.current.scale.setScalar(pulseA);
      burstARef.current.rotation.z = t * 0.25;
    }
    if (burstBRef.current) {
      const pulseB = 0.6 + 0.4 * Math.sin(t * 2.1 + 1.8);
      burstBRef.current.scale.setScalar(pulseB);
      burstBRef.current.rotation.z = -t * 0.2;
    }
  });

  return (
    <group position={[0, -0.05, 0]}>
      {/* Tiered Obsidian Rooftop Skydeck */}
      <mesh position={[0, -0.28, -0.15]}>
        <cylinderGeometry args={[2.25, 2.5, 0.26, 48]} />
        <meshStandardMaterial color="#0A0E24" metalness={0.86} roughness={0.22} />
      </mesh>

      {/* Upper Gold-Trimmed Center Pad */}
      <mesh position={[0, -0.1, 0]}>
        <cylinderGeometry args={[1.32, 1.5, 0.14, 48]} />
        <meshStandardMaterial color="#131936" metalness={0.82} roughness={0.24} />
      </mesh>

      {/* Rotating Champagne Light Ring */}
      <mesh ref={outerRingRef} position={[0, -0.02, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.38, 0.036, 16, 64]} />
        <meshStandardMaterial
          color="#FDE68A"
          emissive="#F59E0B"
          emissiveIntensity={1.45}
          metalness={0.92}
          roughness={0.14}
        />
      </mesh>

      {/* Angled Rooftop Searchlight Beams */}
      <mesh position={[-1.8, 1.35, -1.2]} rotation={[0, 0, -0.32]}>
        <coneGeometry args={[0.55, 3.4, 20, 1, true]} />
        <meshBasicMaterial color="#FDE68A" transparent opacity={0.075} depthWrite={false} />
      </mesh>
      <mesh position={[1.75, 1.35, -1.2]} rotation={[0, 0, 0.34]}>
        <coneGeometry args={[0.55, 3.4, 20, 1, true]} />
        <meshBasicMaterial color="#818CF8" transparent opacity={0.075} depthWrite={false} />
      </mesh>

      {/* Illuminated City Skyline Monolith Towers */}
      {(isRich ? SKYLINE_TOWERS : SKYLINE_TOWERS.slice(0, 3)).map((tower) => (
        <group key={tower.id} position={[tower.x, tower.h / 2 - 0.42, tower.z]}>
          <mesh>
            <boxGeometry args={[tower.w, tower.h, 0.42]} />
            <meshStandardMaterial color={tower.color} metalness={0.5} roughness={0.4} />
          </mesh>
          {/* Glowing Architectural Crown Band */}
          <mesh position={[0, tower.h * 0.36, 0.22]}>
            <boxGeometry args={[tower.w * 0.72, 0.07, 0.02]} />
            <meshStandardMaterial
              color={tower.window}
              emissive={tower.window}
              emissiveIntensity={1.4}
            />
          </mesh>
          <mesh position={[0, tower.h * 0.14, 0.22]}>
            <boxGeometry args={[tower.w * 0.6, 0.05, 0.02]} />
            <meshStandardMaterial
              color={tower.window}
              emissive={tower.window}
              emissiveIntensity={1.1}
            />
          </mesh>
        </group>
      ))}

      {/* 3D Firework Starbursts in Midnight Sky */}
      <group ref={burstARef} position={[-1.95, 2.65, -1.85]}>
        <FireworkStarburst position={[0, 0, 0]} color="#FDE68A" scale={1} />
      </group>
      {isRich && (
        <group ref={burstBRef} position={[1.85, 2.45, -1.95]}>
          <FireworkStarburst position={[0, 0, 0]} color="#38BDF8" scale={0.85} />
        </group>
      )}
    </group>
  );
}
