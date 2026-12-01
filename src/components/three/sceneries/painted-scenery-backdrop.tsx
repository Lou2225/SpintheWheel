"use client";

import type { ThemePreset } from "@/themes";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  Color,
  LinearFilter,
  SRGBColorSpace,
  type ShaderMaterial,
  type Texture,
  TextureLoader,
} from "three";

const VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.999, 1.0);
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  precision highp float;
  varying vec2 vUv;

  uniform sampler2D uMap;
  uniform float uHasMap;
  uniform float uFade;
  uniform float uTime;
  uniform float uViewportAspect;
  uniform float uImageAspect;
  uniform float uFocusX;
  uniform float uFocusY;
  uniform vec2 uParallax;
  uniform vec3 uSkyTop;
  uniform vec3 uSkyMid;
  uniform vec3 uSkyHorizon;
  uniform vec3 uGlowColor;

  void main() {
    // Fallback / pre-load sky gradient matching the theme
    vec3 lowerMix = mix(uSkyHorizon, uSkyMid, smoothstep(0.0, 0.55, vUv.y));
    vec3 fallbackSky = mix(lowerMix, uSkyTop, smoothstep(0.45, 1.0, vUv.y));

    if (uHasMap < 0.5) {
      gl_FragColor = vec4(fallbackSky, 1.0);
      return;
    }

    // Object-fit: cover UV math with smart focal anchoring:
    // - Widescreen desktop keeps the full 16:9 panoramic composition (pedestal left-center, calm scenery right)
    // - Portrait mobile smoothly crops around uFocusX so the pedestal centers right under the mobile wheel
    vec2 uv = vUv;
    float overscan = 0.955; // 4.5% zoom margin for smooth pointer parallax without edge reveal
    vec2 centered = (uv - 0.5) * overscan + 0.5;

    if (uViewportAspect < uImageAspect) {
      // Taller than 16:9 (tablets & portrait phones): crop horizontally around pedestal focus
      float scaleX = uViewportAspect / uImageAspect;
      float portraitFactor = smoothstep(1.35, 0.8, uViewportAspect);
      float anchorX = mix(0.5, uFocusX, portraitFactor);
      float minOffset = 0.0;
      float maxOffset = max(0.0, 1.0 - scaleX);
      float offsetX = clamp(anchorX - scaleX * 0.5, minOffset, maxOffset);
      uv.x = offsetX + centered.x * scaleX;
      uv.y = centered.y;
    } else {
      // Wider than 16:9 (ultrawide monitors): crop slightly vertically around mid-lower focal area
      float scaleY = uImageAspect / uViewportAspect;
      float offsetY = clamp(0.48 - scaleY * 0.5, 0.0, max(0.0, 1.0 - scaleY));
      uv.x = centered.x;
      uv.y = offsetY + centered.y * scaleY;
    }

    // Apply clamped 2.5D pointer parallax
    uv = clamp(uv + uParallax, vec2(0.002), vec2(0.998));

    vec3 texColor = texture2D(uMap, uv).rgb;

    // Subtle living aura pulsing upward from the painted pedestal where the 3D wheel floats
    float pulse = 0.78 + 0.22 * sin(uTime * 1.45);
    vec2 auraCenter = vec2(uFocusX, uFocusY + 0.14);
    float auraDist = distance(uv * vec2(1.0, 0.75), auraCenter * vec2(1.0, 0.75));
    float aura = smoothstep(0.32, 0.0, auraDist) * 0.14 * pulse;
    texColor += uGlowColor * aura;

    // Soft desktop right-side readability scrim so the frosted registration/wall card stays crisp
    float isDesktop = smoothstep(1.05, 1.35, uViewportAspect);
    float rightScrim = smoothstep(0.54, 0.98, vUv.x) * 0.28 * isDesktop;
    texColor *= (1.0 - rightScrim);

    // Subtle filmic edge vignette
    float edgeDist = distance(vUv, vec2(0.5));
    float vignette = smoothstep(0.88, 0.34, edgeDist);
    texColor *= mix(0.82, 1.0, vignette);

    vec3 finalColor = mix(fallbackSky, texColor, uFade);
    gl_FragColor = vec4(finalColor, 1.0);
  }
`;

interface PaintedSceneryBackdropProps {
  theme: ThemePreset;
  animate: boolean;
}

/**
 * Full-bleed WebGL painted environment backdrop rendered inside the single persistent `<Canvas>`.
 * Displays the detailed wheel-less artwork (`public/sceneries/<id>.webp`) with responsive
 * focal-point cropping (desktop panoramic / mobile pedestal-centered), gentle 2.5D pointer
 * parallax, and a living pedestal glow aura behind the interactive 3D Prize Wheel.
 */
export function PaintedSceneryBackdrop({ theme, animate }: PaintedSceneryBackdropProps) {
  const { size } = useThree();
  const materialRef = useRef<ShaderMaterial | null>(null);
  const textureRef = useRef<Texture | null>(null);
  const loadedUrlRef = useRef<string | null>(null);
  const fadeRef = useRef(0);
  const pointerTargetRef = useRef({ x: 0, y: 0 });
  const pointerCurrentRef = useRef({ x: 0, y: 0 });

  const imageUrl = theme.scenery.backdropImage;

  const uniforms = useMemo(
    () => ({
      uMap: { value: null as Texture | null },
      uHasMap: { value: 0 },
      uFade: { value: 0 },
      uTime: { value: 0 },
      uViewportAspect: { value: 16 / 9 },
      uImageAspect: { value: 1376 / 768 },
      uFocusX: { value: 0.33 },
      uFocusY: { value: 0.28 },
      uParallax: { value: [0, 0] as [number, number] },
      uSkyTop: { value: new Color("#070B18") },
      uSkyMid: { value: new Color("#0B2C2A") },
      uSkyHorizon: { value: new Color("#166534") },
      uGlowColor: { value: new Color("#F5B841") },
    }),
    [],
  );

  // Sync theme colors & focal coordinates whenever scenery preset switches
  useEffect(() => {
    const mat = materialRef.current;
    if (!mat) return;
    (mat.uniforms.uSkyTop?.value as Color | undefined)?.set(theme.shaderUniforms.skyTopHex);
    (mat.uniforms.uSkyMid?.value as Color | undefined)?.set(theme.shaderUniforms.skyMidHex);
    (mat.uniforms.uSkyHorizon?.value as Color | undefined)?.set(theme.shaderUniforms.skyHorizonHex);
    (mat.uniforms.uGlowColor?.value as Color | undefined)?.set(theme.scenery.pointLightHex);
    if (mat.uniforms.uFocusX) mat.uniforms.uFocusX.value = theme.scenery.pedestalFocusX ?? 0.33;
    if (mat.uniforms.uFocusY) mat.uniforms.uFocusY.value = theme.scenery.pedestalFocusY ?? 0.28;
  }, [theme]);

  // Track subtle pointer coordinates for 2.5D parallax
  useEffect(() => {
    if (!animate) {
      pointerTargetRef.current = { x: 0, y: 0 };
      return;
    }
    const handlePointerMove = (e: PointerEvent) => {
      pointerTargetRef.current.x = (e.clientX / window.innerWidth - 0.5) * -0.022;
      pointerTargetRef.current.y = (e.clientY / window.innerHeight - 0.5) * 0.016;
    };
    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    return () => window.removeEventListener("pointermove", handlePointerMove);
  }, [animate]);

  // Load and dispose WebP scenery texture cleanly
  useEffect(() => {
    if (!imageUrl || loadedUrlRef.current === imageUrl) {
      return;
    }

    let cancelled = false;
    const loader = new TextureLoader();
    fadeRef.current = 0;

    loader.load(
      imageUrl,
      (tex) => {
        if (cancelled) {
          tex.dispose();
          return;
        }
        tex.colorSpace = SRGBColorSpace;
        tex.minFilter = LinearFilter;
        tex.magFilter = LinearFilter;
        tex.generateMipmaps = false;
        tex.needsUpdate = true;

        const prevTex = textureRef.current;
        textureRef.current = tex;
        loadedUrlRef.current = imageUrl;

        const mat = materialRef.current;
        if (mat) {
          if (mat.uniforms.uMap) mat.uniforms.uMap.value = tex;
          if (mat.uniforms.uHasMap) mat.uniforms.uHasMap.value = 1;
          const img = tex.image as { width?: number; height?: number } | undefined;
          if (img?.width && img?.height && mat.uniforms.uImageAspect) {
            mat.uniforms.uImageAspect.value = img.width / img.height;
          }
        }
        if (prevTex && prevTex !== tex) {
          prevTex.dispose();
        }
      },
      undefined,
      () => {
        // Silently keep gradient fallback if offline before first cache
      },
    );

    return () => {
      cancelled = true;
    };
  }, [imageUrl]);

  useEffect(() => {
    return () => {
      textureRef.current?.dispose();
      textureRef.current = null;
      loadedUrlRef.current = null;
    };
  }, []);

  useFrame((_, delta) => {
    const mat = materialRef.current;
    if (!mat) return;

    const aspect = size.height > 0 ? size.width / size.height : 16 / 9;
    if (mat.uniforms.uViewportAspect) {
      mat.uniforms.uViewportAspect.value = aspect;
    }

    if (textureRef.current && fadeRef.current < 1) {
      fadeRef.current = Math.min(1, fadeRef.current + delta * 3.2);
      if (mat.uniforms.uFade) {
        mat.uniforms.uFade.value = fadeRef.current;
      }
    }

    if (animate) {
      if (mat.uniforms.uTime) {
        mat.uniforms.uTime.value += delta;
      }
      pointerCurrentRef.current.x +=
        (pointerTargetRef.current.x - pointerCurrentRef.current.x) * Math.min(1, delta * 4);
      pointerCurrentRef.current.y +=
        (pointerTargetRef.current.y - pointerCurrentRef.current.y) * Math.min(1, delta * 4);
      if (mat.uniforms.uParallax) {
        mat.uniforms.uParallax.value = [pointerCurrentRef.current.x, pointerCurrentRef.current.y];
      }
    }
  });

  if (!imageUrl) {
    return null;
  }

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
        toneMapped={false}
      />
    </mesh>
  );
}
