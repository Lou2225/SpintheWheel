"use client";

import { Button } from "@/components/ui/button";
import { SculptedCard, SculptedCardHeader } from "@/components/ui/sculpted-card";
import type { PrizeTierItem } from "@/features/spin/server-store";
import { playUiTap } from "@/lib/audio/sound-effects";
import { formatPesos } from "@/lib/format";
import { useReducedMotion } from "@/lib/perf/quality-tier";
import { expandPrizesToWheelSlots } from "@/lib/spin-math";
import { Disc, Play, RotateCcw, Sparkles } from "lucide-react";
import { useMemo, useState } from "react";

interface WheelLivePreviewCardProps {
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
    return raw.length > 13 ? `${raw.slice(0, 12)}…` : raw;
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
 * Compact, non-scrollable inline Live Preview Prize Wheel card pinned beside
 * the Prize Pool editor. Updates in real time on every wedge edit and supports
 * weighted Test Spins without opening a second WebGL `<Canvas>`.
 */
export function WheelLivePreviewCard({ eventTitle, prizes }: WheelLivePreviewCardProps) {
  const reducedMotion = useReducedMotion();
  const [rotationDeg, setRotationDeg] = useState(0);
  const [isSpinning, setIsSpinning] = useState(false);
  const [lastWinner, setLastWinner] = useState<PrizeTierItem | null>(null);

  const activePrizes = useMemo(() => prizes.filter((p) => p.isActive), [prizes]);
  const visualSlots = useMemo(() => expandPrizesToWheelSlots(activePrizes), [activePrizes]);
  const totalWeight = useMemo(
    () => activePrizes.reduce((sum, p) => sum + Math.max(0, p.weight), 0),
    [activePrizes],
  );
  const sliceAngle = visualSlots.length > 0 ? 360 / visualSlots.length : 360;

  const handleTestSpin = () => {
    if (visualSlots.length < 2 || totalWeight <= 0 || isSpinning) return;
    playUiTap();

    let threshold = Math.random() * totalWeight;
    let pickedPrizeIdx = 0;
    for (let i = 0; i < activePrizes.length; i++) {
      const w = Math.max(0, activePrizes[i]?.weight ?? 0);
      threshold -= w;
      if (threshold <= 0) {
        pickedPrizeIdx = i;
        break;
      }
    }

    const picked = activePrizes[pickedPrizeIdx] ?? null;
    const matchingSlots = visualSlots.filter((s) => s.prizeIndex === pickedPrizeIdx);
    const chosenSlot =
      matchingSlots[Math.floor(Math.random() * matchingSlots.length)] ?? visualSlots[0];
    const pickedSlotIdx = chosenSlot?.slotIndex ?? 0;

    const centerOfSlice = pickedSlotIdx * sliceAngle + sliceAngle / 2;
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
      reducedMotion ? 350 : 3000,
    );
  };

  return (
    <SculptedCard
      variant="gold"
      padding="sm"
      className="flex h-full flex-col justify-between overflow-hidden text-center"
    >
      <SculptedCardHeader
        icon={Disc}
        iconVariant="gold"
        title="Live Wheel Preview"
        subtitle={`${eventTitle || "Untitled Event"} · ${activePrizes.length} prizes · ${visualSlots.length} wedges`}
        tooltip="Reflects your unsaved wedge edits live. Test Spin simulates weighted odds without affecting real stock."
        className="mb-1.5 w-full"
        action={
          <Button
            variant="cmsPill"
            size="sm"
            disabled={isSpinning || rotationDeg === 0}
            onClick={() => {
              playUiTap();
              setRotationDeg(0);
              setLastWinner(null);
            }}
            aria-label="Reset preview wheel"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </Button>
        }
      />

      {visualSlots.length < 2 ? (
        <div className="my-auto flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/15 bg-black/20 px-5 py-8 text-center">
          <Disc className="mb-2.5 h-8 w-8 text-[#fbcfe8]/65" />
          <p className="text-xs font-bold text-white">Add at least 2 active wedges</p>
          <p className="mt-1 max-w-[220px] text-[11px] leading-relaxed text-white/60">
            Your live wheel preview updates automatically as soon as 2 or more wedges are active.
          </p>
        </div>
      ) : (
        <div className="my-auto flex w-full flex-col items-center">
          {/* Compact SVG Wheel */}
          <div className="relative flex w-full max-w-[210px] items-center justify-center xl:max-w-[228px]">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-2 left-1/2 z-20 -translate-x-1/2 drop-shadow-[0_4px_10px_rgba(0,0,0,0.65)]"
            >
              <svg width="24" height="30" viewBox="0 0 30 36" fill="none">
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
              className="h-auto w-full drop-shadow-[0_14px_30px_rgba(0,0,0,0.55)]"
            >
              <title>Live prize wheel preview</title>
              <circle cx="200" cy="200" r="194" fill="#18202c" stroke="#E5B84B" strokeWidth="6" />
              <circle
                cx="200"
                cy="200"
                r="174"
                fill="#090d16"
                stroke="rgba(255,255,255,0.18)"
                strokeWidth="2"
              />

              {RIM_DOTS.map((dot) => (
                <circle
                  key={dot.id}
                  cx={dot.x}
                  cy={dot.y}
                  r="3.2"
                  fill={dot.warm ? "#FDE68A" : "#FBCFE8"}
                  opacity={isSpinning ? 0.95 : 0.7}
                />
              ))}

              <g
                style={{
                  transform: `rotate(${rotationDeg}deg)`,
                  transformOrigin: "200px 200px",
                  transition: isSpinning
                    ? `transform ${reducedMotion ? "0.35s" : "3s"} cubic-bezier(0.12, 0.88, 0.14, 1)`
                    : "none",
                }}
              >
                {visualSlots.map((slot, idx) => {
                  const { prize } = slot;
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
                    <g key={slot.slotKey}>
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
                          fontSize={visualSlots.length > 8 ? "11" : "13"}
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
                          {slot.totalCopies > 1 ? `${pct}% · ${slot.totalCopies}×` : `${pct}%`}
                        </text>
                      </g>
                    </g>
                  );
                })}
              </g>

              <circle cx="200" cy="200" r="28" fill="#090D16" stroke="#F5B841" strokeWidth="4" />
              <circle cx="200" cy="200" r="10" fill="#FBCFE8" />
            </svg>
          </div>

          {/* Outcome Strip */}
          <div className="mt-2.5 flex min-h-[34px] w-full items-center justify-center rounded-xl border border-white/12 bg-black/35 px-3 py-1.5 text-center">
            {lastWinner ? (
              <div className="flex items-center justify-center gap-1.5 truncate text-[11px]">
                <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#f5b841]" />
                <span className="text-white/65">Landed:</span>
                <strong className="truncate font-bold text-white">
                  {resolveWedgeDisplayLabel(lastWinner)}
                </strong>
              </div>
            ) : (
              <p className="font-mono-tech text-[10px] text-white/55">
                {isSpinning
                  ? "Simulating weighted spin…"
                  : totalWeight > 0
                    ? "Click Test Spin to simulate draft odds"
                    : "Set win chances > 0% to test spin"}
              </p>
            )}
          </div>

          <Button
            variant="cmsPrimary"
            size="sm"
            fullWidth
            loading={isSpinning}
            className="mt-2"
            disabled={visualSlots.length < 2 || totalWeight <= 0 || isSpinning}
            onClick={handleTestSpin}
          >
            {!isSpinning && <Play className="h-3.5 w-3.5 shrink-0" />}
            <span>{isSpinning ? "Spinning Preview" : "Test Spin"}</span>
          </Button>
        </div>
      )}
    </SculptedCard>
  );
}
