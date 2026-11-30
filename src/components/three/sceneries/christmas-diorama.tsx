"use client";

import type { QualityTier } from "@/lib/perf/quality-tier";
import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { Group } from "three";

interface ChristmasDioramaProps {
  qualityTier: QualityTier;
  animate: boolean;
}

const PINE_SPECS = [
  { id: "pine-l1", x: -2.1, z: -0.95, scale: 1.05 },
  { id: "pine-l2", x: -1.45, z: -1.45, scale: 0.85 },
  { id: "pine-r1", x: 1.95, z: -1.05, scale: 0.98 },
  { id: "pine-r2", x: 1.35, z: -1.55, scale: 0.78 },
] as const;

const GIFT_SPECS = [
  { id: "gift-1", x: -1.18, y: 0.06, z: 0.35, size: 0.34, box: "#DC2626", ribbon: "#F5B841" },
  { id: "gift-2", x: -0.82, y: 0.0, z: 0.52, size: 0.24, box: "#15803D", ribbon: "#FEF3C7" },
  { id: "gift-3", x: 1.15, y: 0.04, z: 0.32, size: 0.3, box: "#B91C1C", ribbon: "#FBBF24" },
] as const;

const PAROL_RAYS = [0, 1, 2, 3, 4] as const;

function CapizParolStar({
  position,
  scale = 1,
}: { position: [number, number, number]; scale?: number }) {
  return (
    <group position={position} scale={scale}>
      {/* Outer Brass Halo */}
      <mesh>
        <torusGeometry args={[0.32, 0.022, 12, 32]} />
        <meshStandardMaterial color="#F5B841" metalness={0.85} roughness={0.22} />
      </mesh>
      {/* Glowing 5-Point Star Rays */}
      {PAROL_RAYS.map((idx) => {
        const angle = (idx / 5) * Math.PI * 2;
        return (
          <mesh
            key={`ray-${idx}`}
            position={[Math.sin(angle) * 0.14, Math.cos(angle) * 0.14, 0]}
            rotation={[0, 0, -angle]}
          >
            <coneGeometry args={[0.085, 0.3, 4]} />
            <meshStandardMaterial
              color="#FFFBEB"
              emissive="#F5B841"
              emissiveIntensity={1.35}
              roughness={0.25}
            />
          </mesh>
        );
      })}
      {/* Warm Capiz Center Medallion */}
      <mesh>
        <sphereGeometry args={[0.1, 14, 14]} />
        <meshStandardMaterial color="#FEF3C7" emissive="#F59E0B" emissiveIntensity={1.6} />
      </mesh>
    </group>
  );
}

/**
 * Christmas — Parol Plaza 3D Diorama:
 * Snow-dusted cobblestone plaza & glowing brass lantern pedestal beneath the wheel,
 * flanked by layered snow-tipped pine trees, wrapped gift boxes, and glowing Filipino Capiz Parols.
 */
export function ChristmasDiorama({ qualityTier, animate }: ChristmasDioramaProps) {
  const parolsRef = useRef<Group | null>(null);
  const isRich = qualityTier === "high" || qualityTier === "medium";

  useFrame((state) => {
    if (!animate || !parolsRef.current) {
      return;
    }
    const t = state.clock.elapsedTime;
    parolsRef.current.rotation.z = Math.sin(t * 1.1) * 0.04;
    parolsRef.current.position.y = Math.sin(t * 1.6) * 0.05;
  });

  return (
    <group position={[0, -0.05, 0]}>
      {/* Snow-Dusted Cobblestone Plaza Base */}
      <mesh position={[0, -0.32, -0.25]}>
        <cylinderGeometry args={[2.55, 2.85, 0.3, 40]} />
        <meshStandardMaterial color="#27323F" metalness={0.2} roughness={0.85} />
      </mesh>

      {/* Soft Snow Blanket Cap */}
      <mesh position={[0, -0.15, -0.25]}>
        <cylinderGeometry args={[2.46, 2.54, 0.08, 40]} />
        <meshStandardMaterial color="#E2E8F0" metalness={0.05} roughness={0.72} />
      </mesh>

      {/* Glowing Brass Lantern Pedestal directly under the wheel */}
      <mesh position={[0, -0.04, 0]}>
        <cylinderGeometry args={[1.18, 1.38, 0.18, 32]} />
        <meshStandardMaterial color="#7C2D12" metalness={0.65} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.07, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.2, 0.042, 14, 48]} />
        <meshStandardMaterial
          color="#F5B841"
          emissive="#F59E0B"
          emissiveIntensity={1.2}
          metalness={0.85}
          roughness={0.2}
        />
      </mesh>

      {/* Wrapped Gift Boxes with Gold Ribbons */}
      {GIFT_SPECS.map((g) => (
        <group key={g.id} position={[g.x, g.y, g.z]} rotation={[0, 0.35, 0]}>
          <mesh>
            <boxGeometry args={[g.size, g.size, g.size]} />
            <meshStandardMaterial color={g.box} roughness={0.45} metalness={0.15} />
          </mesh>
          <mesh>
            <boxGeometry args={[g.size + 0.02, g.size + 0.02, g.size * 0.22]} />
            <meshStandardMaterial
              color={g.ribbon}
              emissive={g.ribbon}
              emissiveIntensity={0.25}
              metalness={0.7}
              roughness={0.25}
            />
          </mesh>
          <mesh>
            <boxGeometry args={[g.size * 0.22, g.size + 0.02, g.size + 0.02]} />
            <meshStandardMaterial
              color={g.ribbon}
              emissive={g.ribbon}
              emissiveIntensity={0.25}
              metalness={0.7}
              roughness={0.25}
            />
          </mesh>
        </group>
      ))}

      {/* Layered Snow-Tipped Pine Trees */}
      {(isRich ? PINE_SPECS : PINE_SPECS.slice(0, 2)).map((pine) => (
        <group key={pine.id} position={[pine.x, -0.1, pine.z]} scale={pine.scale}>
          <mesh position={[0, 0.22, 0]}>
            <cylinderGeometry args={[0.09, 0.12, 0.44, 10]} />
            <meshStandardMaterial color="#4A2C1D" roughness={0.9} />
          </mesh>
          <mesh position={[0, 0.65, 0]}>
            <coneGeometry args={[0.58, 0.78, 8]} />
            <meshStandardMaterial color="#0F4C3A" roughness={0.8} />
          </mesh>
          <mesh position={[0, 1.12, 0]}>
            <coneGeometry args={[0.45, 0.68, 8]} />
            <meshStandardMaterial color="#156046" roughness={0.78} />
          </mesh>
          <mesh position={[0, 1.54, 0]}>
            <coneGeometry args={[0.31, 0.56, 8]} />
            <meshStandardMaterial color="#E2E8F0" roughness={0.6} />
          </mesh>
        </group>
      ))}

      {/* Twin Festive Lamp Posts & Suspended Capiz Parol Stars */}
      <group ref={parolsRef}>
        <mesh position={[-1.78, 1.15, -0.55]}>
          <cylinderGeometry args={[0.04, 0.055, 2.55, 10]} />
          <meshStandardMaterial color="#92400E" metalness={0.7} roughness={0.32} />
        </mesh>
        <CapizParolStar position={[-1.78, 2.5, -0.55]} scale={0.95} />

        {isRich && (
          <>
            <mesh position={[1.72, 1.05, -0.65]}>
              <cylinderGeometry args={[0.04, 0.055, 2.35, 10]} />
              <meshStandardMaterial color="#92400E" metalness={0.7} roughness={0.32} />
            </mesh>
            <CapizParolStar position={[1.72, 2.3, -0.65]} scale={0.85} />
          </>
        )}
      </group>
    </group>
  );
}
