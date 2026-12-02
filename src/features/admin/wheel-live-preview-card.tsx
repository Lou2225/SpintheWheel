"use client";

import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { SculptedCard, SculptedCardHeader } from "@/components/ui/sculpted-card";
import { Tooltip } from "@/components/ui/tooltip";
import type { PrizeTierItem } from "@/features/spin/server-store";
import { playUiTap } from "@/lib/audio/sound-effects";
import { formatPesos } from "@/lib/format";
import { useReducedMotion } from "@/lib/perf/quality-tier";
import { type ExpandedWheelSlot, expandPrizesToWheelSlots } from "@/lib/spin-math";
import { Disc, Maximize2, Play, RotateCcw, Sparkles } from "lucide-react";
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

function resolveWedgeDisplayLabel(prize: PrizeTierItem, compact: boolean): string {
  const rType = prize.rewardType ?? "cash";
  if (rType === "cash") {
    return prize.amountPhp > 0 ? formatPesos(prize.amountPhp) : prize.label.en || "Cash";
  }
  const raw = prize.label.en.trim() || prize.tierName.en.trim();
  const maxLen = compact ? 9 : 13;
  if (raw) {
    return raw.length > maxLen ? `${raw.slice(0, maxLen - 1)}…` : raw;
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

interface PreviewWheelSvgProps {
  visualSlots: readonly ExpandedWheelSlot<PrizeTierItem>[];
  sliceAngle: number;
  totalWeight: number;
  rotationDeg: number;
  isSpinning: boolean;
  reducedMotion: boolean;
  enlarged?: boolean;
}

function PreviewWheelSvg({
  visualSlots,
  sliceAngle,
  totalWeight,
  rotationDeg,
  isSpinning,
  reducedMotion,
  enlarged = false,
}: PreviewWheelSvgProps) {
  const count = visualSlots.length;
  const isDense = count >= 14;
  const showSubtitle = enlarged ? count <= 18 : count <= 10;
  const labelFontSize =
    count >= 22
      ? enlarged
        ? 8.5
        : 7.5
      : count >= 14
        ? enlarged
          ? 10
          : 8.5
        : count > 8
          ? 11
          : 13;
  const subFontSize = count >= 14 ? 7.5 : 9.5;
  const textRadius = isDense ? 124 : 114;

  return (
    <div
      className={`relative flex aspect-square items-center justify-center ${
        enlarged
          ? "w-full max-w-[360px] sm:max-w-[420px]"
          : "h-[152px] w-[152px] max-w-full xl:h-full xl:max-h-[156px] xl:w-auto"
      }`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-1.5 left-1/2 z-20 -translate-x-1/2 drop-shadow-[0_4px_10px_rgba(0,0,0,0.65)]"
      >
        <svg width={enlarged ? 28 : 20} height={enlarged ? 34 : 24} viewBox="0 0 30 36" fill="none">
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
        className="h-full w-full drop-shadow-[0_14px_30px_rgba(0,0,0,0.55)]"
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
            const textPos = polarToCartesian(200, 200, textRadius, midAngle);
            const pct =
              totalWeight > 0 ? ((Math.max(0, prize.weight) / totalWeight) * 100).toFixed(0) : "0";
            const label = resolveWedgeDisplayLabel(prize, isDense && !enlarged);
            // Keep left-half labels upright instead of upside-down
            const textRot = midAngle > 180 ? midAngle + 90 : midAngle - 90;

            return (
              <g key={slot.slotKey}>
                <path
                  d={describeWedgePath(200, 200, 172, startAngle, endAngle)}
                  fill={prize.color}
                  stroke="rgba(255,255,255,0.35)"
                  strokeWidth={isDense ? "1" : "1.5"}
                />
                <g transform={`translate(${textPos.x}, ${textPos.y}) rotate(${textRot})`}>
                  <text
                    y={showSubtitle ? -4 : 0}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill="#FFFFFF"
                    fontSize={labelFontSize}
                    fontWeight="800"
                    style={{
                      textShadow: "0 1px 4px rgba(0,0,0,0.85)",
                      fontFamily: "system-ui, -apple-system, sans-serif",
                    }}
                  >
                    {label}
                  </text>
                  {showSubtitle && (
                    <text
                      y="9"
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill="rgba(255,255,255,0.88)"
                      fontSize={subFontSize}
                      fontWeight="700"
                      style={{
                        textShadow: "0 1px 3px rgba(0,0,0,0.85)",
                        fontFamily: "ui-monospace, SFMono-Regular, monospace",
                      }}
                    >
                      {slot.totalCopies > 1 ? `${pct}% · ${slot.totalCopies}×` : `${pct}%`}
                    </text>
                  )}
                </g>
              </g>
            );
          })}
        </g>

        <circle cx="200" cy="200" r="28" fill="#090D16" stroke="#F5B841" strokeWidth="4" />
        <circle cx="200" cy="200" r="10" fill="#FBCFE8" />
      </svg>
    </div>
  );
}

/**
 * Compact, non-scrollable inline Live Preview Prize Wheel card pinned beside
 * the Prize Pool editor. Updates in real time on every wedge edit, supports
 * weighted Test Spins, and includes an Enlarge modal for inspecting dense wheels.
 */
export function WheelLivePreviewCard({ eventTitle, prizes }: WheelLivePreviewCardProps) {
  const reducedMotion = useReducedMotion();
  const [rotationDeg, setRotationDeg] = useState(0);
  const [isSpinning, setIsSpinning] = useState(false);
  const [lastWinner, setLastWinner] = useState<PrizeTierItem | null>(null);
  const [isEnlarged, setIsEnlarged] = useState(false);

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

  const handleReset = () => {
    playUiTap();
    setRotationDeg(0);
    setLastWinner(null);
  };

  const outcomeBanner = (
    <div className="flex min-h-[30px] w-full items-center justify-center rounded-xl border border-white/12 bg-black/35 px-3 py-1 text-center">
      {lastWinner ? (
        <div className="flex items-center justify-center gap-1.5 truncate text-[11px]">
          <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#f5b841]" />
          <span className="text-white/65">Landed:</span>
          <strong className="truncate font-bold text-white">
            {resolveWedgeDisplayLabel(lastWinner, false)}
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
  );

  return (
    <>
      <SculptedCard
        variant="gold"
        padding="sm"
        className="flex h-full min-h-0 flex-col justify-between gap-2 text-center"
      >
        <SculptedCardHeader
          icon={Disc}
          iconVariant="gold"
          title="Live Wheel Preview"
          subtitle={`${eventTitle || "Untitled Event"} · ${activePrizes.length} prizes · ${visualSlots.length} wedges`}
          tooltip="Reflects your unsaved wedge edits live. Test Spin simulates weighted odds without affecting real stock."
          className="mb-0 w-full shrink-0"
          action={
            <div className="flex items-center gap-1.5">
              {visualSlots.length >= 2 && (
                <Tooltip content="Enlarge wheel preview" side="bottom">
                  <Button
                    variant="cmsPill"
                    size="sm"
                    onClick={() => {
                      playUiTap();
                      setIsEnlarged(true);
                    }}
                    aria-label="Enlarge wheel preview"
                  >
                    <Maximize2 className="h-3.5 w-3.5" />
                  </Button>
                </Tooltip>
              )}
              <Tooltip content="Reset preview wheel" side="bottom">
                <Button
                  variant="cmsPill"
                  size="sm"
                  disabled={isSpinning || rotationDeg === 0}
                  onClick={handleReset}
                  aria-label="Reset preview wheel"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </Button>
              </Tooltip>
            </div>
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
          <div className="flex min-h-0 flex-1 flex-col items-center justify-between gap-2 pt-0.5">
            <div className="flex min-h-[120px] w-full flex-1 items-center justify-center py-1.5 xl:min-h-0">
              <PreviewWheelSvg
                visualSlots={visualSlots}
                sliceAngle={sliceAngle}
                totalWeight={totalWeight}
                rotationDeg={rotationDeg}
                isSpinning={isSpinning}
                reducedMotion={reducedMotion}
              />
            </div>

            <div className="flex w-full shrink-0 flex-col gap-1.5">
              {outcomeBanner}

              <Button
                variant="cmsPrimary"
                size="sm"
                fullWidth
                loading={isSpinning}
                disabled={visualSlots.length < 2 || totalWeight <= 0 || isSpinning}
                onClick={handleTestSpin}
              >
                {!isSpinning && <Play className="h-3.5 w-3.5 shrink-0" />}
                <span>{isSpinning ? "Spinning Preview" : "Test Spin"}</span>
              </Button>
            </div>
          </div>
        )}
      </SculptedCard>

      {/* Enlarged Interactive Preview Modal */}
      <Modal
        open={isEnlarged}
        onClose={() => setIsEnlarged(false)}
        title="Live Wheel Preview"
        subtitle={`${eventTitle || "Untitled Event"} · ${activePrizes.length} active prizes · ${visualSlots.length} wheel wedges`}
        icon={Disc}
        size="md"
      >
        <div className="flex flex-col items-center gap-4 pt-2">
          <PreviewWheelSvg
            visualSlots={visualSlots}
            sliceAngle={sliceAngle}
            totalWeight={totalWeight}
            rotationDeg={rotationDeg}
            isSpinning={isSpinning}
            reducedMotion={reducedMotion}
            enlarged
          />

          {outcomeBanner}

          <div className="grid w-full grid-cols-2 gap-2.5">
            <Button
              variant="cmsPill"
              size="md"
              fullWidth
              disabled={isSpinning || rotationDeg === 0}
              onClick={handleReset}
            >
              <RotateCcw className="h-3.5 w-3.5 shrink-0" />
              <span>Reset</span>
            </Button>
            <Button
              variant="cmsPrimary"
              size="md"
              fullWidth
              loading={isSpinning}
              disabled={visualSlots.length < 2 || totalWeight <= 0 || isSpinning}
              onClick={handleTestSpin}
            >
              {!isSpinning && <Play className="h-3.5 w-3.5 shrink-0" />}
              <span>{isSpinning ? "Spinning" : "Test Spin"}</span>
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}
