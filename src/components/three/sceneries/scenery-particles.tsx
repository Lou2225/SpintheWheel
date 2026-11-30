"use client";

import type { ParticleBehavior } from "@/themes";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import type { BufferAttribute, Points } from "three";

interface SceneryParticlesProps {
  behavior: ParticleBehavior;
  colorHex: string;
  count: number;
  animate: boolean;
}

const CONFETTI_PALETTE: readonly [number, number, number][] = [
  [0.93, 0.28, 0.6],
  [0.13, 0.83, 0.93],
  [0.98, 0.75, 0.14],
  [0.66, 0.33, 0.97],
  [0.2, 0.83, 0.6],
];

/**
 * Directional GPU-friendly 3D particle atmosphere tailored to each built-in scenery:
 * - `snowfall`: gentle downward snowflakes with horizontal wind sway
 * - `sparklers`: brisk upward golden champagne sparks
 * - `confetti`: tumbling multicolor celebration flecks
 * - `spooky-mist`: slow swirling arcane violet/amber wisps
 * - `fireflies`: lazily drifting warm pond fireflies
 * - `rising-orbs`: subtle rising studio bokeh
 */
export function SceneryParticles({ behavior, colorHex, count, animate }: SceneryParticlesProps) {
  const pointsRef = useRef<Points | null>(null);
  const posAttrRef = useRef<BufferAttribute | null>(null);

  const { initialPositions, speeds, phases, vertexColors } = useMemo(() => {
    const pos = new Float32Array(count * 3);
    const spd = new Float32Array(count);
    const phs = new Float32Array(count);
    const cols = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      const s1 = Math.sin(i * 12.9898 + 1.1) * 43758.5453;
      const s2 = Math.sin(i * 78.233 + 2.3) * 43758.5453;
      const s3 = Math.sin(i * 39.425 + 3.7) * 43758.5453;
      const rx = s1 - Math.floor(s1);
      const ry = s2 - Math.floor(s2);
      const rz = s3 - Math.floor(s3);

      pos[i * 3] = (rx - 0.5) * 11.5;
      pos[i * 3 + 1] = (ry - 0.5) * 7.5;
      pos[i * 3 + 2] = -2.2 - rz * 3.4;

      spd[i] = 0.45 + rz * 0.85;
      phs[i] = rx * Math.PI * 2;

      const c = CONFETTI_PALETTE[i % CONFETTI_PALETTE.length] ?? [1, 0.85, 0.4];
      cols[i * 3] = c[0];
      cols[i * 3 + 1] = c[1];
      cols[i * 3 + 2] = c[2];
    }
    return { initialPositions: pos, speeds: spd, phases: phs, vertexColors: cols };
  }, [count]);

  const livePositions = useMemo(() => new Float32Array(initialPositions), [initialPositions]);

  useFrame((state, delta) => {
    if (!animate || !posAttrRef.current) {
      return;
    }
    const elapsed = state.clock.elapsedTime;
    const arr = posAttrRef.current.array as Float32Array;
    const clampedDelta = Math.min(delta, 0.05);

    for (let i = 0; i < count; i++) {
      const ix = i * 3;
      const iy = ix + 1;
      const speed = speeds[i] ?? 0.6;
      const phase = phases[i] ?? 0;

      if (behavior === "snowfall") {
        arr[iy] = (arr[iy] ?? 0) - clampedDelta * (0.48 * speed);
        arr[ix] = (arr[ix] ?? 0) + Math.sin(elapsed * 0.9 + phase) * clampedDelta * 0.24;
        if ((arr[iy] ?? 0) < -3.9) {
          arr[iy] = 3.9;
        }
      } else if (behavior === "confetti") {
        arr[iy] = (arr[iy] ?? 0) - clampedDelta * (0.72 * speed);
        arr[ix] = (arr[ix] ?? 0) + Math.cos(elapsed * 2.2 + phase) * clampedDelta * 0.35;
        if ((arr[iy] ?? 0) < -3.9) {
          arr[iy] = 3.9;
        }
      } else if (behavior === "sparklers" || behavior === "rising-orbs") {
        const mult = behavior === "sparklers" ? 0.85 : 0.36;
        arr[iy] = (arr[iy] ?? 0) + clampedDelta * (mult * speed);
        arr[ix] = (arr[ix] ?? 0) + Math.sin(elapsed * 1.1 + phase) * clampedDelta * 0.14;
        if ((arr[iy] ?? 0) > 3.9) {
          arr[iy] = -3.9;
        }
      } else if (behavior === "spooky-mist") {
        arr[ix] = (arr[ix] ?? 0) + Math.cos(elapsed * 0.55 + phase) * clampedDelta * 0.35;
        arr[iy] = (arr[iy] ?? 0) + Math.sin(elapsed * 0.45 + phase) * clampedDelta * 0.2;
      } else {
        // fireflies
        arr[ix] = (arr[ix] ?? 0) + Math.sin(elapsed * 0.75 + phase) * clampedDelta * 0.28;
        arr[iy] = (arr[iy] ?? 0) + Math.cos(elapsed * 0.95 + phase * 1.3) * clampedDelta * 0.24;
      }
    }

    posAttrRef.current.needsUpdate = true;
  });

  const pointSize =
    behavior === "snowfall"
      ? 0.085
      : behavior === "confetti"
        ? 0.105
        : behavior === "fireflies"
          ? 0.1
          : behavior === "spooky-mist"
            ? 0.14
            : 0.075;

  const isMultiColor = behavior === "confetti";

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute ref={posAttrRef} attach="attributes-position" args={[livePositions, 3]} />
        {isMultiColor && <bufferAttribute attach="attributes-color" args={[vertexColors, 3]} />}
      </bufferGeometry>
      <pointsMaterial
        size={pointSize}
        color={isMultiColor ? "#FFFFFF" : colorHex}
        vertexColors={isMultiColor}
        transparent
        opacity={behavior === "spooky-mist" ? 0.45 : 0.78}
        depthWrite={false}
      />
    </points>
  );
}
