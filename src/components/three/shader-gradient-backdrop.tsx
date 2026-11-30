"use client";

import type { ThemePreset } from "@/themes";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { Color, type ShaderMaterial } from "three";

const VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.999, 1.0);
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  precision mediump float;
  varying vec2 vUv;

  uniform float uTime;
  uniform vec3 uSkyTop;
  uniform vec3 uSkyMid;
  uniform vec3 uSkyHorizon;
  uniform vec3 uAccentGlow;
  uniform float uGrainIntensity;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  void main() {
    vec2 uv = vUv;

    float wave = sin(uv.x * 3.14159 + uTime * 0.35) * 0.04
               + cos(uv.y * 2.5 - uTime * 0.25) * 0.03;

    float y = clamp(uv.y + wave, 0.0, 1.0);

    vec3 lowerMix = mix(uSkyHorizon, uSkyMid, smoothstep(0.0, 0.55, y));
    vec3 skyColor = mix(lowerMix, uSkyTop, smoothstep(0.45, 1.0, y));

    float radialDist = distance(uv, vec2(0.5, 0.38));
    float halo = smoothstep(0.68, 0.0, radialDist);
    float pulse = 0.85 + 0.15 * sin(uTime * 0.8);
    skyColor += uAccentGlow * halo * 0.16 * pulse;

    float grain = (hash(uv * 800.0 + fract(uTime)) - 0.5) * uGrainIntensity;
    skyColor += vec3(grain);

    gl_FragColor = vec4(skyColor, 1.0);
  }
`;

interface ShaderGradientBackdropProps {
  theme: ThemePreset;
  animate: boolean;
}

/**
 * Custom GLSL gradient backdrop shader.
 */
export function ShaderGradientBackdrop({ theme, animate }: ShaderGradientBackdropProps) {
  const materialRef = useRef<ShaderMaterial | null>(null);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uSkyTop: { value: new Color(theme.shaderUniforms.skyTopHex) },
      uSkyMid: { value: new Color(theme.shaderUniforms.skyMidHex) },
      uSkyHorizon: { value: new Color(theme.shaderUniforms.skyHorizonHex) },
      uAccentGlow: { value: new Color(theme.shaderUniforms.accentGlowHex) },
      uGrainIntensity: { value: theme.shaderUniforms.grainIntensity },
    }),
    [theme],
  );

  useFrame((_state, delta) => {
    if (!animate || !materialRef.current) {
      return;
    }
    const timeUniform = materialRef.current.uniforms.uTime;
    if (timeUniform) {
      timeUniform.value += delta * theme.shaderUniforms.pulseSpeed;
    }
  });

  return (
    <mesh frustumCulled={false} renderOrder={-10}>
      <planeGeometry args={[2, 2]} />
      <shaderMaterial
        ref={materialRef}
        vertexShader={VERTEX_SHADER}
        fragmentShader={FRAGMENT_SHADER}
        uniforms={uniforms}
        depthWrite={false}
        depthTest={false}
      />
    </mesh>
  );
}
