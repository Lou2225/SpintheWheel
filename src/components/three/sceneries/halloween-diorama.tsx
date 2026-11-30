"use client";

import type { QualityTier } from "@/lib/perf/quality-tier";
import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { Group, Mesh } from "three";

interface HalloweenDioramaProps {
  qualityTier: QualityTier;
  animate: boolean;
}

const PUMPKINS = [
  { id: "pump-l1", x: -1.35, y: 0.08, z: 0.35, scale: 0.32, rotY: 0.4 },
  { id: "pump-l2", x: -0.92, y: 0.02, z: 0.62, scale: 0.22, rotY: 0.15 },
  { id: "pump-r1", x: 1.32, y: 0.06, z: 0.32, scale: 0.29, rotY: -0.35 },
] as const;

const RUIN_PILLARS = [
  { id: "pillar-l1", x: -2.05, z: -0.95, h: 1.95 },
  { id: "pillar-l2", x: -1.45, z: -1.55, h: 1.35 },
  { id: "pillar-r1", x: 1.95, z: -1.0, h: 1.75 },
  { id: "pillar-r2", x: 1.4, z: -1.55, h: 1.25 },
] as const;

/**
 * Halloween — Haunted Altar 3D Diorama:
 * Cracked octagonal gothic stone altar with a bubbling glowing purple mystic well
 * directly underneath the floating roulette wheel, surrounded by jack-o'-lanterns,
 * weathered stone ruins, and a luminous harvest moon.
 */
export function HalloweenDiorama({ qualityTier, animate }: HalloweenDioramaProps) {
  const cauldronGlowRef = useRef<Mesh | null>(null);
  const bubbleGroupRef = useRef<Group | null>(null);
  const isRich = qualityTier === "high" || qualityTier === "medium";

  useFrame((state) => {
    if (!animate) {
      return;
    }
    const t = state.clock.elapsedTime;
    if (cauldronGlowRef.current) {
      cauldronGlowRef.current.rotation.z = t * 0.45;
      const pulse = 1 + Math.sin(t * 2.6) * 0.04;
      cauldronGlowRef.current.scale.set(pulse, pulse, 1);
    }
    if (bubbleGroupRef.current) {
      bubbleGroupRef.current.position.y = 0.08 + Math.sin(t * 3.1) * 0.07;
      bubbleGroupRef.current.rotation.y = t * 0.7;
    }
  });

  return (
    <group position={[0, -0.05, 0]}>
      {/* Octagonal Gothic Stone Altar Base */}
      <mesh position={[0, -0.32, -0.15]}>
        <cylinderGeometry args={[2.35, 2.6, 0.32, 8]} />
        <meshStandardMaterial color="#1F1A29" metalness={0.22} roughness={0.86} />
      </mesh>

      {/* Raised Carved Stone Well Rim */}
      <mesh position={[0, -0.04, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.18, 0.16, 12, 8]} />
        <meshStandardMaterial color="#2D263C" metalness={0.18} roughness={0.82} />
      </mesh>

      {/* Glowing Mystic Purple Cauldron Pool inside the Well */}
      <mesh ref={cauldronGlowRef} position={[0, -0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[1.08, 24]} />
        <meshStandardMaterial
          color="#9333EA"
          emissive="#A855F7"
          emissiveIntensity={1.65}
          roughness={0.25}
        />
      </mesh>

      {/* Bubbling Purple Mystic Orbs rising from Well */}
      <group ref={bubbleGroupRef} position={[0, 0.08, 0]}>
        <mesh position={[-0.36, 0.04, 0.18]}>
          <sphereGeometry args={[0.09, 12, 12]} />
          <meshStandardMaterial color="#D8B4FE" emissive="#A855F7" emissiveIntensity={1.6} />
        </mesh>
        <mesh position={[0.32, 0.1, -0.15]}>
          <sphereGeometry args={[0.07, 12, 12]} />
          <meshStandardMaterial color="#F97316" emissive="#F97316" emissiveIntensity={1.5} />
        </mesh>
        <mesh position={[0.05, 0.02, 0.42]}>
          <sphereGeometry args={[0.06, 10, 10]} />
          <meshStandardMaterial color="#C084FC" emissive="#9333EA" emissiveIntensity={1.4} />
        </mesh>
      </group>

      {/* Carved Glowing Jack-o'-Lanterns */}
      {PUMPKINS.map((p) => (
        <group key={p.id} position={[p.x, p.y, p.z]} rotation={[0, p.rotY, 0]} scale={p.scale}>
          <mesh scale={[1.12, 0.88, 1.12]}>
            <sphereGeometry args={[1, 16, 14]} />
            <meshStandardMaterial
              color="#EA580C"
              emissive="#F97316"
              emissiveIntensity={0.48}
              roughness={0.55}
            />
          </mesh>
          {/* Glowing Carved Eyes */}
          <mesh position={[-0.3, 0.18, 0.96]}>
            <coneGeometry args={[0.15, 0.2, 3]} />
            <meshStandardMaterial color="#FEF08A" emissive="#FACC15" emissiveIntensity={2.2} />
          </mesh>
          <mesh position={[0.3, 0.18, 0.96]}>
            <coneGeometry args={[0.15, 0.2, 3]} />
            <meshStandardMaterial color="#FEF08A" emissive="#FACC15" emissiveIntensity={2.2} />
          </mesh>
          {/* Stem */}
          <mesh position={[0, 0.92, 0]} rotation={[0, 0, 0.15]}>
            <cylinderGeometry args={[0.08, 0.15, 0.35, 8]} />
            <meshStandardMaterial color="#3F2E21" roughness={0.9} />
          </mesh>
        </group>
      ))}

      {/* Weathered Gothic Ruin Pillars */}
      {(isRich ? RUIN_PILLARS : RUIN_PILLARS.slice(0, 2)).map((pillar) => (
        <group key={pillar.id} position={[pillar.x, pillar.h / 2 - 0.3, pillar.z]}>
          <mesh>
            <cylinderGeometry args={[0.17, 0.22, pillar.h, 8]} />
            <meshStandardMaterial color="#272035" roughness={0.88} />
          </mesh>
          <mesh position={[0, pillar.h / 2 + 0.06, 0]}>
            <boxGeometry args={[0.46, 0.12, 0.46]} />
            <meshStandardMaterial color="#342B47" roughness={0.85} />
          </mesh>
        </group>
      ))}

      {/* Luminous Harvest Moon Backdrop */}
      {isRich && (
        <mesh position={[-2.15, 2.55, -2.55]}>
          <sphereGeometry args={[0.52, 24, 24]} />
          <meshStandardMaterial color="#FEF3C7" emissive="#FB923C" emissiveIntensity={1.15} />
        </mesh>
      )}
    </group>
  );
}
