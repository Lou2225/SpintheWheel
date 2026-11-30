"use client";

import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import type { PrizeTierItem } from "@/features/spin/server-store";
import { playUiTap } from "@/lib/audio/sound-effects";
import { formatPesos } from "@/lib/format";
import { useReducedMotion } from "@/lib/perf/quality-tier";
import { Play, RotateCcw, Sparkles } from "lucide-react";
import { useMemo, useState } from "react";

interface WheelLivePreviewModalProps {
  open: boolean;
  onClose: () => void;
  eventTitle: string;
  prizes: readonly PrizeTierItem[];
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeWedgePath(
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number,
): string {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? "0" : "1";
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y} Z`;
}

function resolveWedgeDisplayLabel(prize: PrizeTierItem): string {
  const rType = prize.rewardType ?? "cash";
  if (rType === "cash") {
    return prize.amountPhp > 0 ? formatPesos(prize.amountPhp) : prize.label.en || "Cash";
  }
  const raw = prize.label.en.trim() || prize.tierName.en.trim();
  if (raw) {
    return raw.length > 14 ? `${raw.slice(0, 13)}…` : raw;
  }
  if (rType === "try_again") return "Try Again";
  if (rType === "no_prize") return "Consolation";
  return "Gift Item";
}

const RIM_DOTS = Array.from({ length: 24 }, (_, idx) => {
  const angle = (idx / 24) * 360;
  const pt = polarToCartesian(200, 200, 184, angle);
  return { id: `dot-${idx}`, x: pt.x, y: pt.y, warm: idx % 2 === 0 };
});

/**
 * Real-time interactive SVG Live Preview of the Prize Wheel inside `/admin`.
 * Reflects unsaved draft wedges immediately and lets the organizer test-spin
 * using weighted odds without spinning up a second WebGL `<Canvas>`.
 */
export function WheelLivePreviewModal({
  open,
  onClose,
  eventTitle,
  prizes,
}: WheelLivePreviewModalProps) {
  const reducedMotion = useReducedMotion();
  const [rotationDeg, setRotationDeg] = useState(0);
  const [isSpinning, setIsSpinning] = useState(false);
  const [lastWinner, setLastWinner] = useState<PrizeTierItem | null>(null);

  const activePrizes = useMemo(() => prizes.filter((p) => p.isActive), [prizes]);
  const totalWeight = useMemo(
    () => activePrizes.reduce((sum, p) => sum + Math.max(0, p.weight), 0),
    [activePrizes],
  );

  const sliceAngle = activePrizes.length > 0 ? 360 / activePrizes.length : 360;

  const handleTestSpin = () => {
    if (activePrizes.length < 2 || totalWeight <= 0 || isSpinning) return;
    playUiTap();

    // Pick a weighted random preview winner matching the draft odds
    let threshold = Math.random() * totalWeight;
    let pickedIdx = 0;
    for (let i = 0; i < activePrizes.length; i++) {
      const w = Math.max(0, activePrizes[i]?.weight ?? 0);
      threshold -= w;
      if (threshold <= 0) {
        pickedIdx = i;
        break;
      }
    }

    const picked = activePrizes[pickedIdx] ?? null;
    const centerOfSlice = pickedIdx * sliceAngle + sliceAngle / 2;
    const jitter = (Math.random() - 0.5) * sliceAngle * 0.45;
    const targetMod = (360 - ((centerOfSlice + jitter) % 360) + 360) % 360;
    const currentMod = ((rotationDeg % 360) + 360) % 360;
    const delta = ((targetMod - currentMod + 360) % 360) + (reducedMotion ? 360 : 1800);

    setIsSpinning(true);
    setLastWinner(null);
    setRotationDeg((prev) => prev + delta);

    window.setTimeout(
      () => {
        setIsSpinning(false);
        setLastWinner(picked);
      },
      reducedMotion ? 350 : 3200,
    );
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Live Prize Wheel Preview"
      subtitle={`${eventTitle || "Untitled Event"} · ${activePrizes.length} active segments (live draft)`}
      size="md"
      footer={
        <>
          <Button
            variant="cmsPill"
            size="sm"
            onClick={() => {
              setRotationDeg(0);
              setLastWinner(null);
            }}
            disabled={isSpinning}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset</span>
          </Button>
          <Button
            variant="cmsPrimary"
            size="sm"
            disabled={activePrizes.length < 2 || totalWeight <= 0 || isSpinning}
            onClick={handleTestSpin}
          >
            <Play className="h-3.5 w-3.5" />
            <span>{isSpinning ? "Spinning…" : "Test Spin"}</span>
          </Button>
        </>
      }
    >
      {activePrizes.length < 2 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/15 bg-black/25 px-6 py-12 text-center">
          <p className="text-sm font-bold text-white">Add at least 2 active wedges</p>
          <p className="mt-1 max-w-xs text-xs text-white/60">
            Configure 2 or more active prize wedges in the pool editor to preview and test-spin your
            wheel live.
          </p>
        </div>
      ) : (
        <div className="flex flex-col items-center">
          {/* Interactive SVG Wheel */}
          <div className="relative flex w-full max-w-[320px] items-center justify-center">
            {/* Top Pointer Flapper */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-2.5 left-1/2 z-20 -translate-x-1/2 drop-shadow-[0_4px_10px_rgba(0,0,0,0.65)]"
            >
              <svg width="30" height="36" viewBox="0 0 30 36" fill="none">
                <title>Wheel pointer</title>
                <path
                  d="M15 34L3 10C1.8 6 4.8 2 9 2H21C25.2 2 28.2 6 27 10L15 34Z"
                  fill="#F5B841"
                  stroke="#FFF7D6"
                  strokeWidth="2.2"
                />
                <circle cx="15" cy="10" r="3.5" fill="#090D16" />
              </svg>
            </div>

            <svg
              viewBox="0 0 400 400"
              className="h-auto w-full drop-shadow-[0_18px_40px_rgba(0,0,0,0.6)]"
            >
              <title>Live prize wheel preview</title>
              {/* Outer Gold Rim */}
              <circle cx="200" cy="200" r="194" fill="#18202c" stroke="#E5B84B" strokeWidth="6" />
              <circle
                cx="200"
                cy="200"
                r="174"
                fill="#090d16"
                stroke="rgba(255,255,255,0.18)"
                strokeWidth="2"
              />

              {/* 24 Rim LEDs */}
              {RIM_DOTS.map((dot) => (
                <circle
                  key={dot.id}
                  cx={dot.x}
                  cy={dot.y}
                  r="3.2"
                  fill={dot.warm ? "#FDE68A" : "#FBCFE8"}
                  opacity={isSpinning ? 0.95 : 0.72}
                />
              ))}

              {/* Rotating Rotor */}
              <g
                style={{
                  transform: `rotate(${rotationDeg}deg)`,
                  transformOrigin: "200px 200px",
                  transition: isSpinning
                    ? `transform ${reducedMotion ? "0.35s" : "3.2s"} cubic-bezier(0.12, 0.88, 0.14, 1)`
                    : "none",
                }}
              >
                {activePrizes.map((prize, idx) => {
                  const startAngle = idx * sliceAngle;
                  const endAngle = startAngle + sliceAngle;
                  const midAngle = startAngle + sliceAngle / 2;
                  const textPos = polarToCartesian(200, 200, 114, midAngle);
                  const pct =
                    totalWeight > 0
                      ? ((Math.max(0, prize.weight) / totalWeight) * 100).toFixed(0)
                      : "0";
                  const label = resolveWedgeDisplayLabel(prize);

                  return (
                    <g key={prize.id}>
                      <path
                        d={describeWedgePath(200, 200, 172, startAngle, endAngle)}
                        fill={prize.color}
                        stroke="rgba(255,255,255,0.35)"
                        strokeWidth="1.5"
                      />
                      <g
                        transform={`translate(${textPos.x}, ${textPos.y}) rotate(${midAngle - 90})`}
                      >
                        <text
                          textAnchor="middle"
                          dominantBaseline="central"
                          fill="#FFFFFF"
                          fontSize={activePrizes.length > 8 ? "11" : "13"}
                          fontWeight="800"
                          style={{
                            textShadow: "0 1px 4px rgba(0,0,0,0.75)",
                            fontFamily: "system-ui, -apple-system, sans-serif",
                          }}
                        >
                          {label}
                        </text>
                        <text
                          y="14"
                          textAnchor="middle"
                          dominantBaseline="central"
                          fill="rgba(255,255,255,0.85)"
                          fontSize="9.5"
                          fontWeight="700"
                          style={{
                            textShadow: "0 1px 3px rgba(0,0,0,0.8)",
                            fontFamily: "ui-monospace, SFMono-Regular, monospace",
                          }}
                        >
                          {pct}%
                        </text>
                      </g>
                    </g>
                  );
                })}
              </g>

              {/* Center Hub */}
              <circle cx="200" cy="200" r="28" fill="#090D16" stroke="#F5B841" strokeWidth="4" />
              <circle cx="200" cy="200" r="10" fill="#FBCFE8" />
            </svg>
          </div>

          {/* Test Spin Outcome Pill */}
          <div className="mt-4 flex min-h-[42px] w-full items-center justify-center rounded-2xl border border-white/15 bg-black/35 px-4 py-2 text-center">
            {lastWinner ? (
              <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
                <Sparkles className="h-3.5 w-3.5 text-[#f5b841]" />
                <span className="text-white/70">Test landed on:</span>
                <strong className="font-bold text-white">
                  {resolveWedgeDisplayLabel(lastWinner)}
                </strong>
                {lastWinner.tierName.en && (
                  <span className="rounded-full border border-white/15 bg-white/10 px-2 py-0.5 font-mono-tech text-[10px] text-[#fbcfe8]">
                    {lastWinner.tierName.en}
                  </span>
                )}
              </div>
            ) : (
              <p className="font-mono-tech text-[11px] text-white/55">
                {isSpinning
                  ? "Simulating weighted spin…"
                  : "Click Test Spin to simulate your current draft odds"}
              </p>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
