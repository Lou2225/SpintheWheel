"use client";

import { DEFAULT_EVENT_PRIZES } from "@/features/spin/server-store";
import { useStageDirector } from "@/features/spin/stage-director-context";
import { playPegTick, playSpinWindup, playWinStinger } from "@/lib/audio/sound-effects";
import { formatPesos } from "@/lib/format";
import { useI18n } from "@/lib/i18n/context";
import {
  computeDeterministicLanding,
  expandPrizesToWheelSlots,
  resolveSegmentFromRotationDeg,
  resolveVisualSlotIndexForPrize,
} from "@/lib/spin-math";
import type { ThemePreset } from "@/themes";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  type CanvasTexture,
  DoubleSide,
  type Group,
  type Mesh,
  type MeshBasicMaterial,
  type MeshStandardMaterial,
} from "three";
import { createSegmentLabelTexture } from "./segment-label-texture";

interface PrizeWheelSceneProps {
  theme: ThemePreset;
  animate: boolean;
}

interface SpinPhysicsState {
  active: boolean;
  elapsedSec: number;
  durationSec: number;
  startRotationDeg: number;
  targetRotationDeg: number;
  lastTickSegment: number;
  flapperKick: number;
  winningSegmentIndex: number | null;
  shockwaveProgress: number;
}

interface FloatingGemSpec {
  id: string;
  baseX: number;
  baseY: number;
  baseZ: number;
  scale: number;
  layer: "fg" | "bg" | "far";
  shape: "octa" | "dodeca" | "torus" | "coin";
  color: string;
  floatDuration: number;
  phaseOffset: number;
}

interface FloatingGemRuntime {
  rx: number;
  ry: number;
  angle: number;
}

const RIM_LED_COUNT = 24;

const RIM_LED_SPECS = Array.from({ length: RIM_LED_COUNT }, (_, idx) => {
  const angle = (idx / RIM_LED_COUNT) * Math.PI * 2;
  return {
    id: `rim-led-deg-${Math.round((angle * 180) / Math.PI)}`,
    index: idx,
    x: Math.sin(angle) * 1.66,
    y: Math.cos(angle) * 1.66,
  };
});

const FLOATING_GEM_SPECS: readonly FloatingGemSpec[] = [
  {
    id: "gem-b1",
    baseX: -2.2,
    baseY: 1.15,
    baseZ: 0.7,
    scale: 0.22,
    layer: "fg",
    shape: "octa",
    color: "#E5B84B",
    floatDuration: 5.0,
    phaseOffset: 0.0,
  },
  {
    id: "gem-b2",
    baseX: -0.7,
    baseY: -1.25,
    baseZ: 0.65,
    scale: 0.15,
    layer: "fg",
    shape: "coin",
    color: "#10B981",
    floatDuration: 7.0,
    phaseOffset: 0.7,
  },
  {
    id: "gem-b3",
    baseX: 1.85,
    baseY: 1.05,
    baseZ: 0.75,
    scale: 0.24,
    layer: "fg",
    shape: "dodeca",
    color: "#3B82F6",
    floatDuration: 6.0,
    phaseOffset: 1.4,
  },
  {
    id: "gem-b4",
    baseX: 0.15,
    baseY: 1.65,
    baseZ: 0.5,
    scale: 0.17,
    layer: "fg",
    shape: "torus",
    color: "#E5B84B",
    floatDuration: 8.0,
    phaseOffset: 2.1,
  },
  {
    id: "gem-b5",
    baseX: -2.65,
    baseY: -1.1,
    baseZ: 0.6,
    scale: 0.18,
    layer: "fg",
    shape: "dodeca",
    color: "#14B8A6",
    floatDuration: 5.5,
    phaseOffset: 2.8,
  },
  {
    id: "gem-b6",
    baseX: 2.55,
    baseY: -0.35,
    baseZ: 0.65,
    scale: 0.2,
    layer: "fg",
    shape: "octa",
    color: "#6366F1",
    floatDuration: 6.5,
    phaseOffset: 3.5,
  },
  {
    id: "gem-b7",
    baseX: -1.35,
    baseY: 1.55,
    baseZ: -1.2,
    scale: 0.14,
    layer: "bg",
    shape: "coin",
    color: "#E5B84B",
    floatDuration: 9.0,
    phaseOffset: 4.2,
  },
  {
    id: "gem-b8",
    baseX: 1.1,
    baseY: -0.2,
    baseZ: -1.4,
    scale: 0.14,
    layer: "bg",
    shape: "octa",
    color: "#10B981",
    floatDuration: 11.0,
    phaseOffset: 4.9,
  },
  {
    id: "gem-b9",
    baseX: -1.6,
    baseY: -1.45,
    baseZ: -1.1,
    scale: 0.14,
    layer: "bg",
    shape: "torus",
    color: "#3B82F6",
    floatDuration: 10.0,
    phaseOffset: 5.6,
  },
  {
    id: "gem-l1",
    baseX: -3.0,
    baseY: 1.75,
    baseZ: -2.2,
    scale: 0.17,
    layer: "far",
    shape: "dodeca",
    color: "#E5B84B",
    floatDuration: 10.0,
    phaseOffset: 1.2,
  },
  {
    id: "gem-l2",
    baseX: 2.9,
    baseY: 0.85,
    baseZ: -2.4,
    scale: 0.23,
    layer: "far",
    shape: "torus",
    color: "#14B8A6",
    floatDuration: 12.0,
    phaseOffset: 2.4,
  },
  {
    id: "gem-l3",
    baseX: 2.2,
    baseY: -1.55,
    baseZ: -2.1,
    scale: 0.19,
    layer: "far",
    shape: "octa",
    color: "#8B5CF6",
    floatDuration: 14.0,
    phaseOffset: 3.6,
  },
];

/**
 * Mobile-First & Desktop-Responsive 3D Prize Wheel Scene:
 * - Automatically scales the 3D Wheel & camera distance based on viewport aspect ratio
 *   so mobile portrait screens (e.g. 360x800) frame the entire outer gold rim, 24 LEDs,
 *   and top pointer flapper without edge cropping or header overlap!
 * - Real-time cursor/touch tilt & pointer-repelled 3D gems
 * - Time-of-Day adaptive ambient & rim lighting
 */
export function PrizeWheelScene({ theme, animate }: PrizeWheelSceneProps) {
  const {
    mode,
    skyPalette,
    accentHex,
    transitionBurstId,
    spinTarget,
    activePrizes,
    eventConfig,
    setMode,
  } = useStageDirector();
  const { locale } = useI18n();
  const showAmounts = eventConfig?.settings.showAmounts ?? true;
  const { size } = useThree();
  const isDesktop = size.width >= 1024;
  const aspect = size.height > 0 ? size.width / size.height : 1;
  const showStudioGems = theme.scenery.diorama === "studio";
  const hasPaintedBackdrop = Boolean(theme.scenery.backdropImage);

  // Responsive wheel scale:
  // - On desktop with painted backdrop, scale slightly to 0.86 so the wheel floats harmoniously
  //   above the painted pedestal/well/altar without hiding surrounding arches or landmarks.
  // - On narrow mobile viewports (aspect ~0.45 on 360x800), keep generous side margins.
  const mobileResponsiveScale = isDesktop
    ? hasPaintedBackdrop
      ? 0.86
      : 1
    : Math.max(0.56, Math.min(0.84, aspect * 1.34));

  const wheelGroupRef = useRef<Group | null>(null);
  const wheelRotorRef = useRef<Group | null>(null);
  const pointerFlapperRef = useRef<Group | null>(null);
  const shockwaveMeshRef = useRef<Mesh | null>(null);
  const shockwaveMatRef = useRef<MeshBasicMaterial | null>(null);
  const ledMatRefs = useRef<(MeshStandardMaterial | null)[]>([]);
  const wedgeMatRefs = useRef<(MeshStandardMaterial | null)[]>([]);
  const gemMeshRefs = useRef<(Mesh | null)[]>([]);

  const prizes = activePrizes.length >= 2 ? activePrizes : DEFAULT_EVENT_PRIZES;
  const visualSlots = useMemo(() => expandPrizesToWheelSlots(prizes), [prizes]);
  const segmentCount = visualSlots.length;
  const segmentArcRad = (Math.PI * 2) / segmentCount;

  const mouseTargetRef = useRef({ x: 0, y: 0 });
  const currentMouseRef = useRef({ x: 0, y: 0 });

  const transitionBurstRef = useRef({
    active: false,
    elapsedSec: 0,
    durationSec: 1.55,
  });

  const gemRuntimeRef = useRef<FloatingGemRuntime[]>(
    FLOATING_GEM_SPECS.map((_, i) => ({
      rx: 0,
      ry: 0,
      angle: i * 0.6,
    })),
  );

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      mouseTargetRef.current.x = e.clientX / window.innerWidth - 0.5;
      mouseTargetRef.current.y = -(e.clientY / window.innerHeight - 0.5);
    };
    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    return () => window.removeEventListener("pointermove", handlePointerMove);
  }, []);

  useEffect(() => {
    if (transitionBurstId > 0) {
      transitionBurstRef.current = {
        active: true,
        elapsedSec: 0,
        durationSec: 1.55,
      };
    }
  }, [transitionBurstId]);

  const spinStateRef = useRef<SpinPhysicsState>({
    active: false,
    elapsedSec: 0,
    durationSec: 6.6,
    startRotationDeg: 0,
    targetRotationDeg: 0,
    lastTickSegment: -1,
    flapperKick: 0,
    winningSegmentIndex: null,
    shockwaveProgress: 0,
  });

  const segmentTextures = useMemo<(CanvasTexture | null)[]>(() => {
    const isFil = locale === "fil";
    return visualSlots.map(({ prize }) => {
      const rType = prize.rewardType ?? "cash";
      const localizedLabel = prize.label[locale] || prize.label.en;
      const localizedTier = prize.tierName[locale] || prize.tierName.en;
      const amountText =
        rType === "try_again"
          ? isFil
            ? "ULITIN"
            : "TRY AGAIN"
          : rType === "no_prize"
            ? isFil
              ? "BAWI NEXT"
              : "NEXT TIME"
            : rType === "item"
              ? localizedLabel.toUpperCase()
              : showAmounts
                ? formatPesos(prize.amountPhp)
                : localizedTier.toUpperCase();
      const tierText =
        rType === "try_again"
          ? isFil
            ? "LIBRENG IKOT"
            : "FREE RE-SPIN"
          : rType === "no_prize"
            ? isFil
              ? "BAWI SA SUSUNOD"
              : "BETTER LUCK"
            : rType === "cash" && !showAmounts
              ? isFil
                ? "SORPRESA"
                : "MYSTERY PRIZE"
              : localizedTier;

      return createSegmentLabelTexture({
        amountText,
        tierText,
        accentColor: prize.color,
      });
    });
  }, [visualSlots, showAmounts, locale]);

  useEffect(() => {
    return () => {
      for (const tex of segmentTextures) {
        tex?.dispose();
      }
    };
  }, [segmentTextures]);

  useEffect(() => {
    if (mode === "spinning" && spinTarget) {
      const targetVisualIndex = resolveVisualSlotIndexForPrize(
        visualSlots,
        spinTarget.segmentIndex,
        spinTarget.landingJitter,
        spinTarget.prizeId,
      );
      const landing = computeDeterministicLanding({
        segmentIndex: targetVisualIndex,
        segmentCount,
        landingJitter: spinTarget.landingJitter,
        fullTurns: 7,
      });

      const currentRad = wheelRotorRef.current?.rotation.z ?? 0;
      const currentDeg = ((-currentRad * 180) / Math.PI) % 360;

      if (animate) {
        playSpinWindup();
      }

      spinStateRef.current = {
        active: true,
        elapsedSec: 0,
        durationSec: animate ? 6.6 : 0.25,
        startRotationDeg: currentDeg,
        targetRotationDeg: landing.finalRotationDeg,
        lastTickSegment: resolveSegmentFromRotationDeg(currentDeg, segmentCount),
        flapperKick: 0,
        winningSegmentIndex: targetVisualIndex,
        shockwaveProgress: 0,
      };
    } else if (mode === "landed" && spinTarget && !spinStateRef.current.active) {
      // Restored from hard refresh on the Reveal screen: snap wheel directly to the winning visual slot!
      const targetVisualIndex = resolveVisualSlotIndexForPrize(
        visualSlots,
        spinTarget.segmentIndex,
        spinTarget.landingJitter,
        spinTarget.prizeId,
      );
      const landing = computeDeterministicLanding({
        segmentIndex: targetVisualIndex,
        segmentCount,
        landingJitter: spinTarget.landingJitter,
        fullTurns: 4,
      });
      if (wheelRotorRef.current) {
        wheelRotorRef.current.rotation.z = -landing.finalRotationRad;
      }
      spinStateRef.current.winningSegmentIndex = targetVisualIndex;
      spinStateRef.current.shockwaveProgress = 1;
    } else if (mode === "ready" || mode === "backdrop") {
      spinStateRef.current.winningSegmentIndex = null;
      spinStateRef.current.shockwaveProgress = 0;
    }
  }, [mode, spinTarget, segmentCount, visualSlots, animate]);

  useFrame((state, delta) => {
    const elapsed = state.clock.elapsedTime;
    const isHeroStage =
      mode === "entering" || mode === "ready" || mode === "spinning" || mode === "landed";
    const spin = spinStateRef.current;

    currentMouseRef.current.x += (mouseTargetRef.current.x - currentMouseRef.current.x) * 0.06;
    currentMouseRef.current.y += (mouseTargetRef.current.y - currentMouseRef.current.y) * 0.06;
    const mx = currentMouseRef.current.x;
    const my = currentMouseRef.current.y;

    let arrivalSpinRad = 0;
    let arrivalZoomZ = 0;
    let gemImplodeFactor = 0;

    const burst = transitionBurstRef.current;
    if (burst.active) {
      burst.elapsedSec += delta;
      const bt = Math.min(1, burst.elapsedSec / burst.durationSec);

      const easeBackOut = 1 + 1.7 * (bt - 1) ** 3 + 0.7 * (bt - 1) ** 2;
      arrivalSpinRad = -easeBackOut * Math.PI * 4;

      if (mode === "entering") {
        arrivalZoomZ = (1 - Math.min(1, bt * 1.25)) * -3.8;
      }

      if (bt < 0.35) {
        const p = bt / 0.35;
        gemImplodeFactor = p * p;
      } else if (bt < 0.5) {
        gemImplodeFactor = 1;
      } else {
        const p = (bt - 0.5) / 0.5;
        gemImplodeFactor = Math.max(0, 1 - (1 - (1 - p) ** 3));
      }

      if (bt >= 1) {
        burst.active = false;
      }
    }

    // Mobile-first & desktop-responsive 3D framing:
    // On mobile portrait, keep the wheel centered horizontally (`x = 0`), placed comfortably
    // in the upper-middle viewport (`y = 0.22` on spin stage, `y = 0.05` on form backdrop)
    // and scaled by `mobileResponsiveScale` so the top pointer never touches the header!
    let targetCamX = 0;
    let targetCamY = 0;
    let targetCamZ = isDesktop ? 5.15 : 5.45;
    let targetWheelX = isDesktop ? (hasPaintedBackdrop ? -1.16 : -1.25) : 0;
    let targetWheelY = isDesktop
      ? hasPaintedBackdrop
        ? 0.34
        : 0.04
      : hasPaintedBackdrop
        ? 0.24
        : 0.08;
    let targetWheelRotY = (isDesktop ? 0.24 : 0) + mx * 0.45;
    let targetWheelRotX = -my * 0.3;

    if (mode === "confirm") {
      targetWheelX = isDesktop ? (hasPaintedBackdrop ? -1.22 : -1.32) : 0.14;
      targetWheelRotY = (isDesktop ? 0.32 : -0.22) + mx * 0.42;
    } else if (mode === "wall") {
      targetWheelX = isDesktop ? (hasPaintedBackdrop ? -1.34 : -1.45) : -0.35;
      targetWheelRotY = 0.36 + mx * 0.38;
    } else if (mode === "entering" || mode === "ready") {
      targetCamZ = isDesktop ? 4.85 : 5.2;
      targetWheelX = isDesktop ? -1.08 : 0;
      targetWheelY = isDesktop
        ? hasPaintedBackdrop
          ? 0.32
          : 0.06
        : hasPaintedBackdrop
          ? 0.28
          : 0.2;
      targetWheelRotY = (isDesktop ? 0.2 : 0) + mx * 0.42;
    } else if (mode === "spinning") {
      const t = Math.min(1, spin.elapsedSec / spin.durationSec);
      targetWheelX = isDesktop ? -1.08 : 0;
      targetWheelY = isDesktop
        ? hasPaintedBackdrop
          ? 0.32
          : 0.06
        : hasPaintedBackdrop
          ? 0.28
          : 0.2;
      if (t < 0.09) {
        targetCamZ = isDesktop ? 4.65 : 5.0;
        targetWheelRotX = -0.06 - my * 0.18;
      } else if (t < 0.55) {
        targetCamZ = isDesktop ? 4.9 : 5.25;
        targetWheelRotY = (isDesktop ? 0.2 : 0) + Math.sin(elapsed * 1.8) * 0.08 + mx * 0.3;
      } else {
        targetCamY = isDesktop ? -0.14 : -0.08;
        targetCamZ = isDesktop ? 4.48 : 4.95;
        targetWheelRotX = -0.08;
      }
    } else if (mode === "landed") {
      targetCamX = 0;
      targetCamY = 0.06;
      targetCamZ = isDesktop ? 4.42 : 4.9;
      targetWheelX = isDesktop ? -1.08 : 0;
      targetWheelY = isDesktop
        ? hasPaintedBackdrop
          ? 0.32
          : 0.06
        : hasPaintedBackdrop
          ? 0.3
          : 0.24;
      targetWheelRotY = (isDesktop ? 0.18 : 0) + mx * 0.38;
    }

    const lerpSpeed = Math.min(1, delta * 5.2);
    state.camera.position.x += (targetCamX - state.camera.position.x) * lerpSpeed;
    state.camera.position.y += (targetCamY - state.camera.position.y) * lerpSpeed;
    state.camera.position.z += (targetCamZ - state.camera.position.z) * lerpSpeed;
    state.camera.lookAt(0, isHeroStage && !isDesktop ? 0.12 : 0, 0);

    const floatBobY = animate ? Math.sin(elapsed * 1.1) * 0.05 : 0;

    if (wheelGroupRef.current) {
      wheelGroupRef.current.position.x +=
        (targetWheelX - wheelGroupRef.current.position.x) * lerpSpeed;
      wheelGroupRef.current.position.y +=
        (targetWheelY + floatBobY - wheelGroupRef.current.position.y) * lerpSpeed;
      wheelGroupRef.current.position.z +=
        (-0.35 + arrivalZoomZ - wheelGroupRef.current.position.z) * lerpSpeed;
      wheelGroupRef.current.rotation.y +=
        (targetWheelRotY - wheelGroupRef.current.rotation.y) * lerpSpeed;
      wheelGroupRef.current.rotation.x +=
        (targetWheelRotX - wheelGroupRef.current.rotation.x) * lerpSpeed;
      const currentScale = wheelGroupRef.current.scale.x;
      const nextScale = currentScale + (mobileResponsiveScale - currentScale) * lerpSpeed;
      wheelGroupRef.current.scale.setScalar(nextScale);
    }

    // Update 12 Floating 3D Gems with Parallax, Pointer Repulsion & Implode/Explode
    const pointerWorldX = mx * (isDesktop ? 6.2 : 3.4);
    const pointerWorldY = my * 3.8;
    const horizontalSpread = isDesktop ? 1 : Math.max(0.52, aspect * 1.15);

    for (let i = 0; i < FLOATING_GEM_SPECS.length; i++) {
      const spec = FLOATING_GEM_SPECS[i];
      const mesh = gemMeshRefs.current[i];
      const runtime = gemRuntimeRef.current[i];
      if (!spec || !mesh || !runtime) {
        continue;
      }

      const parallaxMult = spec.layer === "fg" ? 0.65 : spec.layer === "bg" ? -0.35 : -0.18;
      const px = spec.baseX * horizontalSpread + mx * parallaxMult;
      const py = spec.baseY + my * parallaxMult;

      const diffX = pointerWorldX - px;
      const diffY = pointerWorldY - py;
      const dist = Math.sqrt(diffX * diffX + diffY * diffY);

      let targetRx = 0;
      let targetRy = 0;
      let speedMult = 1;

      if (dist < 1.85 && dist > 0.001) {
        const force = (1.85 - dist) / 1.85;
        targetRx = (diffX / dist) * force * -0.95;
        targetRy = (diffY / dist) * force * -0.95;
        speedMult = 1 + force * 5;
      }

      runtime.rx += (targetRx - runtime.rx) * 0.1;
      runtime.ry += (targetRy - runtime.ry) * 0.1;
      runtime.angle += delta * 0.85 * speedMult;

      const phase = (elapsed + spec.phaseOffset) * ((Math.PI * 2) / spec.floatDuration);
      const floatY = animate ? Math.sin(phase) * 0.16 : 0;
      const floatX = animate && spec.layer === "far" ? Math.cos(phase * 0.5) * 0.12 : 0;

      const targetX = (px + runtime.rx + floatX) * (1 - gemImplodeFactor);
      const targetY = (py + runtime.ry + floatY) * (1 - gemImplodeFactor);
      const gemResponsiveScale = isDesktop ? 1 : 0.78;
      const targetScale =
        spec.scale * gemResponsiveScale * Math.max(0.08, 1 - gemImplodeFactor * 0.92);

      mesh.position.set(targetX, targetY, spec.baseZ);
      mesh.scale.setScalar(targetScale);
      mesh.rotation.set(runtime.angle, runtime.angle * 0.7, runtime.angle * 0.4);
    }

    // Animate 24 Rim LEDs
    for (let i = 0; i < RIM_LED_COUNT; i++) {
      const mat = ledMatRefs.current[i];
      if (!mat) {
        continue;
      }
      if (mode === "spinning" || burst.active) {
        const chase = Math.sin(elapsed * 26 - i * 0.65);
        mat.emissiveIntensity = chase > 0.15 ? 2.3 : 0.25;
      } else if (mode === "landed") {
        const flash = 0.5 + 0.5 * Math.sin(elapsed * 10 + (i % 2) * Math.PI);
        mat.emissiveIntensity = 0.6 + flash * 1.9;
      } else {
        const wave = 0.5 + 0.5 * Math.sin(elapsed * 2.5 - i * 0.35);
        mat.emissiveIntensity = 0.35 + wave * 0.75;
      }
    }

    // Highlight winning wedge on landed
    for (let i = 0; i < segmentCount; i++) {
      const wedgeMat = wedgeMatRefs.current[i];
      if (!wedgeMat) {
        continue;
      }
      if (mode === "landed" && spin.winningSegmentIndex !== null) {
        const isWinner = i === spin.winningSegmentIndex;
        const targetEmissive = isWinner ? 0.58 + 0.25 * Math.sin(elapsed * 7) : 0.02;
        wedgeMat.emissiveIntensity += (targetEmissive - wedgeMat.emissiveIntensity) * lerpSpeed;
      } else {
        wedgeMat.emissiveIntensity += (0.14 - wedgeMat.emissiveIntensity) * lerpSpeed;
      }
    }

    // Animate 3D Shockwave Ring on landed
    if (mode === "landed" && shockwaveMeshRef.current && shockwaveMatRef.current) {
      spin.shockwaveProgress = Math.min(1, spin.shockwaveProgress + delta * 1.25);
      const p = spin.shockwaveProgress;
      const scale = 0.4 + p * 2.4;
      shockwaveMeshRef.current.visible = p < 1;
      shockwaveMeshRef.current.scale.set(scale, scale, 1);
      shockwaveMatRef.current.opacity = (1 - p) * 0.75;
    } else if (shockwaveMeshRef.current && shockwaveMatRef.current) {
      shockwaveMeshRef.current.visible = false;
      shockwaveMatRef.current.opacity = 0;
    }

    // Active spin physics & frame-accurate peg ticks
    if (spin.active && wheelRotorRef.current) {
      spin.elapsedSec += delta;
      const t = Math.min(1, spin.elapsedSec / spin.durationSec);

      let currentDeg: number;
      if (t < 0.09 && animate) {
        const windupProgress = t / 0.09;
        const windupEase = Math.sin(windupProgress * Math.PI * 0.5);
        currentDeg = spin.startRotationDeg - 15 * windupEase;
      } else {
        const spinT = animate ? (t - 0.09) / 0.91 : 1;
        const clampedT = Math.max(0, Math.min(1, spinT));
        const easeOutQuint = 1 - (1 - clampedT) ** 5;
        const fromDeg = spin.startRotationDeg - (animate ? 15 : 0);
        currentDeg = fromDeg + (spin.targetRotationDeg - fromDeg) * easeOutQuint;
      }

      wheelRotorRef.current.rotation.z = -(currentDeg * Math.PI) / 180;

      const currentSegment = resolveSegmentFromRotationDeg(
        ((currentDeg % 360) + 360) % 360,
        segmentCount,
      );
      if (currentSegment !== spin.lastTickSegment && t > 0.09) {
        spin.lastTickSegment = currentSegment;
        spin.flapperKick = -0.62;
        playPegTick(1 - t);
      }

      spin.flapperKick *= Math.max(0, 1 - delta * 18);
      if (pointerFlapperRef.current) {
        pointerFlapperRef.current.rotation.z = spin.flapperKick;
      }

      if (t >= 1) {
        spin.active = false;
        spin.shockwaveProgress = 0;
        if (pointerFlapperRef.current) {
          pointerFlapperRef.current.rotation.z = 0;
        }
        playWinStinger();
        setMode("landed");
        spinTarget?.onSpinComplete?.();
      }
      return;
    }

    if (!animate) {
      return;
    }

    if (wheelRotorRef.current) {
      if (burst.active) {
        wheelRotorRef.current.rotation.z = arrivalSpinRad;
      } else if (mode === "backdrop" || mode === "confirm" || mode === "wall") {
        wheelRotorRef.current.rotation.z -= delta * 0.22;
      }
    }
  });

  const rimAccentColor = theme.scenery.dynamicTimeOfDay
    ? accentHex || theme.tokens.accentGold
    : theme.scenery.pointLightHex;

  return (
    <group>
      {/* Scenery-Adaptive Studio & Diorama Lighting */}
      <ambientLight intensity={skyPalette.ambientIntensity} color={theme.tokens.textPrimary} />
      <directionalLight position={[3, 4, 5]} intensity={1.85} color="#FFFFFF" />
      <pointLight position={[2.8, 3.2, 4.2]} intensity={20} color={rimAccentColor} />
      <pointLight position={[-3.2, -2.2, 3.5]} intensity={14} color={theme.tokens.accentPrimary} />

      {/* Layer 1.5: 12 Floating, Pointer-Repelled 3D Gems & Coins (Studio Classic only) */}
      {showStudioGems &&
        FLOATING_GEM_SPECS.map((gem, idx) => (
          <mesh
            key={gem.id}
            ref={(el) => {
              gemMeshRefs.current[idx] = el;
            }}
            position={[gem.baseX, gem.baseY, gem.baseZ]}
            scale={gem.scale}
          >
            {gem.shape === "octa" && <octahedronGeometry args={[1, 0]} />}
            {gem.shape === "dodeca" && <dodecahedronGeometry args={[0.95, 0]} />}
            {gem.shape === "torus" && <torusGeometry args={[0.75, 0.28, 16, 32]} />}
            {gem.shape === "coin" && <cylinderGeometry args={[0.9, 0.9, 0.24, 24]} />}
            <meshStandardMaterial
              color={idx % 2 === 0 ? rimAccentColor : gem.color}
              emissive={mode === "landed" ? rimAccentColor : gem.color}
              emissiveIntensity={mode === "landed" ? 0.65 : 0.25}
              metalness={0.82}
              roughness={0.18}
            />
          </mesh>
        ))}

      {/* Layer 2: Solid 3D Segmented Prize Wheel + Attached Top Pointer Flapper */}
      <group ref={wheelGroupRef} position={[0, 0, -0.35]} scale={mobileResponsiveScale}>
        {/* Expanding 3D Golden Shockwave Ring on Win Reveal */}
        <mesh ref={shockwaveMeshRef} position={[0, 0, 0.16]} visible={false}>
          <ringGeometry args={[0.75, 0.88, 64]} />
          <meshBasicMaterial
            ref={shockwaveMatRef}
            color={theme.tokens.accentGold}
            transparent
            opacity={0}
            depthWrite={false}
            side={DoubleSide}
          />
        </mesh>

        {/* Top 3D Studio Pointer Flapper */}
        <group ref={pointerFlapperRef} position={[0, 1.72, 0.22]}>
          <mesh position={[0, 0.14, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.11, 0.11, 0.1, 20]} />
            <meshStandardMaterial
              color={theme.wheelMaterials.bezelHex}
              metalness={0.9}
              roughness={0.18}
            />
          </mesh>
          <mesh rotation={[0, 0, Math.PI]}>
            <coneGeometry args={[0.14, 0.38, 4]} />
            <meshStandardMaterial
              color={theme.tokens.accentGold}
              emissive={theme.tokens.accentAmber}
              emissiveIntensity={0.8}
              metalness={0.85}
              roughness={0.18}
            />
          </mesh>
        </group>

        <group ref={wheelRotorRef}>
          {/* Dark Obsidian Backing Plate */}
          <mesh position={[0, 0, -0.06]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[1.64, 1.64, 0.08, 64]} />
            <meshStandardMaterial
              color={theme.wheelMaterials.backingPlateHex}
              metalness={0.6}
              roughness={0.4}
            />
          </mesh>

          {/* Outer Brushed Champagne-Gold Bezel Rim */}
          <mesh position={[0, 0, 0.02]}>
            <torusGeometry args={[1.66, 0.095, 24, 72]} />
            <meshStandardMaterial
              color={theme.wheelMaterials.bezelHex}
              metalness={theme.wheelMaterials.bezelMetalness}
              roughness={theme.wheelMaterials.bezelRoughness}
            />
          </mesh>

          {/* 24 Chasing Rim LED Bulbs */}
          {RIM_LED_SPECS.map((led) => (
            <mesh key={led.id} position={[led.x, led.y, 0.11]}>
              <sphereGeometry args={[0.038, 12, 12]} />
              <meshStandardMaterial
                ref={(el) => {
                  ledMatRefs.current[led.index] = el;
                }}
                color={theme.tokens.textPrimary}
                emissive={rimAccentColor}
                emissiveIntensity={0.85}
              />
            </mesh>
          ))}

          {/* Solid 3D Prize Wedges, Divider Blades, Boundary Pegs, and 3D Radial Prize Labels */}
          {(() => {
            // Dynamically fit the label pill inside the wedge's inner chord so it never
            // overflows across divider blades when many wedges/slots are configured.
            const rawHalfAngle = segmentArcRad / 2;
            const maxTangentialAtMid = 2 * 0.82 * Math.sin(rawHalfAngle) * 0.84;
            const labelHeight = Math.min(0.39, Math.max(0.14, maxTangentialAtMid));
            const labelWidth = Math.min(0.78, Math.max(0.5, labelHeight * 2.35));
            const labelRadius = labelWidth < 0.74 ? 1.06 : 0.98;

            return visualSlots.map((slot, index) => {
              const { prize } = slot;
              const startClockAngle = index * segmentArcRad;
              const centerClockAngle = startClockAngle + segmentArcRad / 2;
              const labelTex = segmentTextures[index];
              const wedgeGroupRotZ = -startClockAngle;

              return (
                <group key={slot.slotKey}>
                  <group rotation={[0, 0, wedgeGroupRotZ]}>
                    <mesh position={[0, 0, 0]} rotation={[Math.PI / 2, 0, 0]}>
                      <cylinderGeometry
                        args={[
                          1.56,
                          1.56,
                          0.1,
                          32,
                          1,
                          false,
                          Math.PI - segmentArcRad,
                          segmentArcRad,
                        ]}
                      />
                      <meshStandardMaterial
                        ref={(el) => {
                          wedgeMatRefs.current[index] = el;
                        }}
                        color={prize.color}
                        emissive={prize.color}
                        emissiveIntensity={0.14}
                        roughness={0.3}
                        metalness={0.24}
                      />
                    </mesh>

                    <mesh position={[0, 0.8, 0.06]}>
                      <boxGeometry args={[0.035, 1.54, 0.06]} />
                      <meshStandardMaterial
                        color={theme.wheelMaterials.bezelHex}
                        metalness={0.88}
                        roughness={0.2}
                      />
                    </mesh>
                    <mesh position={[0, 1.56, 0.12]} rotation={[Math.PI / 2, 0, 0]}>
                      <cylinderGeometry args={[0.042, 0.042, 0.14, 14]} />
                      <meshStandardMaterial
                        color={theme.tokens.textPrimary}
                        emissive={theme.tokens.accentGold}
                        emissiveIntensity={0.65}
                        metalness={0.7}
                        roughness={0.2}
                      />
                    </mesh>
                  </group>

                  {labelTex && (
                    <group rotation={[0, 0, -centerClockAngle]}>
                      <mesh
                        position={[0, labelRadius, 0.088]}
                        rotation={[
                          0,
                          0,
                          centerClockAngle > Math.PI ? Math.PI / 2 + Math.PI : Math.PI / 2,
                        ]}
                      >
                        <planeGeometry args={[labelWidth, labelHeight]} />
                        <meshBasicMaterial
                          map={labelTex}
                          transparent
                          depthWrite={false}
                          polygonOffset
                          polygonOffsetFactor={-2}
                          polygonOffsetUnits={-2}
                        />
                      </mesh>
                    </group>
                  )}
                </group>
              );
            });
          })()}

          {/* Center Multi-Stepped Brushed Gold Medallion Hub */}
          <mesh position={[0, 0, 0.07]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.38, 0.44, 0.16, 32]} />
            <meshStandardMaterial
              color={theme.wheelMaterials.bezelHex}
              metalness={0.92}
              roughness={0.18}
            />
          </mesh>
          <mesh position={[0, 0, 0.12]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.24, 0.28, 0.1, 32]} />
            <meshStandardMaterial
              color={theme.wheelMaterials.backingPlateHex}
              metalness={0.7}
              roughness={0.25}
            />
          </mesh>
          <mesh position={[0, 0, 0.17]}>
            <octahedronGeometry args={[0.14, 0]} />
            <meshStandardMaterial
              color={theme.tokens.accentGold}
              emissive={theme.tokens.accentAmber}
              emissiveIntensity={0.6}
              metalness={0.85}
              roughness={0.15}
            />
          </mesh>
        </group>
      </group>
    </group>
  );
}
