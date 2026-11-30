"use client";

import { Button, buttonVariants } from "@/components/ui/button";
import { ColorPicker } from "@/components/ui/color-picker";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import {
  DropdownMenu,
  type DropdownMenuItem,
  type DropdownOption,
  DropdownSelect,
} from "@/components/ui/dropdown";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { SculptedCard, SculptedCardHeader } from "@/components/ui/sculpted-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { Switch } from "@/components/ui/switch";
import { type SegmentedTabItem, SegmentedTabs } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { InfoTooltip, Tooltip } from "@/components/ui/tooltip";
import { saveAdminPrizePoolAction } from "@/features/admin/actions";
import { WheelLivePreviewCard } from "@/features/admin/wheel-live-preview-card";
import type {
  DynamicEventConfig,
  PrizeRewardType,
  PrizeTierItem,
} from "@/features/spin/server-store";
import { useStageDirector } from "@/features/spin/stage-director-context";
import { playUiTap } from "@/lib/audio/sound-effects";
import { formatPesos } from "@/lib/format";
import { clampWheelSlots, normalizePrizePercentages } from "@/lib/spin-math";
import {
  adminPrizeWedgeSchema,
  sanitizeIntegerInput,
  sanitizePercentInput,
} from "@/lib/validation/admin";
import { Banknote, Disc, Gift, Plus, RotateCcw, Save, Scale, Sparkles, Trash2 } from "lucide-react";
import { useCallback, useState } from "react";

interface EventWheelPrizesTabProps {
  event: DynamicEventConfig;
  prizes: readonly PrizeTierItem[];
  onUpdated: () => Promise<void>;
}

type MobileSubView = "prizes" | "preview";
type WedgeFieldErrorKey =
  | "tierName"
  | "label"
  | "amountPhp"
  | "weight"
  | "stockRemaining"
  | "wheelSlots";
type WedgeErrorMap = Record<string, Partial<Record<WedgeFieldErrorKey, string>>>;

const WHEEL_SLOTS_OPTIONS: readonly DropdownOption<string>[] = [
  { value: "1", label: "1× slot", description: "Appears once on the wheel" },
  { value: "2", label: "2× opposite", description: "2 copies on opposite sides (180°)" },
  { value: "3", label: "3× spaced", description: "3 copies spaced evenly (120°)" },
  { value: "4", label: "4× spaced", description: "4 copies spaced evenly (90°)" },
  { value: "5", label: "5× spaced", description: "5 copies distributed evenly" },
  { value: "6", label: "6× spaced", description: "6 copies distributed evenly" },
];

const REWARD_TYPE_OPTIONS: readonly DropdownOption<PrizeRewardType>[] = [
  {
    value: "cash",
    label: "Cash / GCash (₱)",
    description: "Peso payout sent via GCash",
    badgeColor: "#10B981",
  },
  {
    value: "item",
    label: "Object / Gift Item",
    description: "Physical prize or gift reward",
    badgeColor: "#EC4899",
  },
  {
    value: "try_again",
    label: "Try Again (Re-Spin)",
    description: "Grants a free extra spin",
    badgeColor: "#F59E0B",
  },
  {
    value: "no_prize",
    label: "Better Luck Next Time",
    description: "Consolation turn (no payout)",
    badgeColor: "#64748B",
  },
];

/**
 * Event Workspace Tab 1 — Wheel & Prizes:
 * - Top odds, EV/Spin & Budget Cap guardrail strip
 * - Desktop (`xl+`): 7-col scrollable Prize Pool Editor + 5-col always-visible Live Wheel Preview
 * - Mobile (`< xl`): switches cleanly between Prize Pool Editor & Live Wheel Preview
 */
export function EventWheelPrizesTab({ event, prizes, onUpdated }: EventWheelPrizesTabProps) {
  const { refreshPublicEventState } = useStageDirector();
  const { toast } = useToast();

  const [mobileView, setMobileView] = useState<MobileSubView>("prizes");
  const [draftPrizes, setDraftPrizes] = useState<PrizeTierItem[]>(
    prizes.map((p) => ({
      ...p,
      rewardType: p.rewardType ?? "cash",
      wheelSlots: clampWheelSlots(p.wheelSlots ?? 1),
    })),
  );
  const [weightTextDrafts, setWeightTextDrafts] = useState<Record<string, string>>({});
  const [wedgeErrors, setWedgeErrors] = useState<WedgeErrorMap>({});
  const [isSaving, setIsSaving] = useState(false);

  type ConfirmAction = "sync-wheel" | "remove-wedge" | "discard-prizes" | null;
  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);
  const [confirmRemoveIdx, setConfirmRemoveIdx] = useState<number | null>(null);

  const normalizedInitialPrizes = prizes.map((p) => ({
    ...p,
    rewardType: p.rewardType ?? "cash",
    wheelSlots: clampWheelSlots(p.wheelSlots ?? 1),
  }));
  const hasPrizeChanges = JSON.stringify(draftPrizes) !== JSON.stringify(normalizedInitialPrizes);

  const activeDraftPrizes = draftPrizes.filter((p) => p.isActive && p.weight > 0);
  const totalVisualWedges = draftPrizes
    .filter((p) => p.isActive)
    .reduce((sum, p) => sum + clampWheelSlots(p.wheelSlots ?? 1), 0);
  const rawTotalChance = activeDraftPrizes.reduce((sum, p) => sum + p.weight, 0);
  const totalChanceDisplay = Math.round(rawTotalChance * 10) / 10;
  const isBalanced100 = activeDraftPrizes.length > 0 && Math.abs(rawTotalChance - 100) < 0.05;
  const totalWeight = rawTotalChance || 1;

  const expectedValuePhp = Math.round(
    activeDraftPrizes.reduce(
      (sum, p) =>
        (p.rewardType ?? "cash") === "cash" ? sum + (p.weight / totalWeight) * p.amountPhp : sum,
      0,
    ),
  );

  const finiteLiabilityPhp = draftPrizes
    .filter((p) => p.isActive && (p.rewardType ?? "cash") === "cash" && p.stockRemaining !== null)
    .reduce((sum, p) => sum + p.amountPhp * (p.stockRemaining ?? 0), 0);

  const clearWedgeFieldError = (prizeId: string, field?: WedgeFieldErrorKey) => {
    setWedgeErrors((prev) => {
      const existing = prev[prizeId];
      if (!existing) return prev;
      if (!field) {
        const next = { ...prev };
        delete next[prizeId];
        return next;
      }
      if (!existing[field]) return prev;
      const updated = { ...existing };
      delete updated[field];
      const next = { ...prev };
      if (Object.keys(updated).length === 0) {
        delete next[prizeId];
      } else {
        next[prizeId] = updated;
      }
      return next;
    });
  };

  const handlePrizeFieldChange = (
    index: number,
    patch: Partial<PrizeTierItem>,
    clearedField?: WedgeFieldErrorKey,
  ) => {
    const targetId = draftPrizes[index]?.id;
    if (targetId && clearedField) {
      clearWedgeFieldError(targetId, clearedField);
    }
    setDraftPrizes((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item)),
    );
  };

  const handleRewardTypeChange = (index: number, nextType: PrizeRewardType) => {
    const targetId = draftPrizes[index]?.id;
    if (targetId) {
      clearWedgeFieldError(targetId, "amountPhp");
    }
    setDraftPrizes((prev) =>
      prev.map((item, idx) => {
        if (idx !== index) return item;
        if (nextType === "try_again" || nextType === "no_prize") {
          return {
            ...item,
            rewardType: nextType,
            amountPhp: 0,
            stockTotal: null,
            stockRemaining: null,
          };
        }
        return {
          ...item,
          rewardType: nextType,
          amountPhp: nextType === "item" ? 0 : item.amountPhp,
        };
      }),
    );
  };

  const handleAddPrizeByType = (rewardType: PrizeRewardType) => {
    const nextIdx = draftPrizes.length;
    const palette = ["#E5B84B", "#3B82F6", "#10B981", "#EC4899", "#8B5CF6", "#F59E0B", "#64748B"];
    const nextColor =
      rewardType === "item"
        ? "#EC4899"
        : rewardType === "try_again"
          ? "#F59E0B"
          : rewardType === "no_prize"
            ? "#64748B"
            : (palette[nextIdx % palette.length] ?? "#E5B84B");

    setDraftPrizes((prev) => [
      ...prev,
      {
        id: `prize-${rewardType}-${Date.now()}`,
        segmentIndex: nextIdx,
        sortOrder: nextIdx,
        rewardType,
        label: { en: "", fil: "" },
        tierName: { en: "", fil: "" },
        amountPhp: 0,
        weight: 0,
        stockTotal: null,
        stockRemaining: null,
        wheelSlots: 1,
        color: nextColor,
        isActive: true,
      },
    ]);
  };

  const handleAutoBalance100 = () => {
    playUiTap();
    const activeIndices: number[] = [];
    const activeValues: number[] = [];
    draftPrizes.forEach((p, idx) => {
      if (p.isActive && p.weight > 0) {
        activeIndices.push(idx);
        activeValues.push(p.weight);
      }
    });
    if (activeIndices.length === 0) return;

    const normalized = normalizePrizePercentages(activeValues);
    setWeightTextDrafts({});
    setDraftPrizes((prev) =>
      prev.map((item, idx) => {
        const pos = activeIndices.indexOf(idx);
        if (pos === -1) return item;
        return { ...item, weight: normalized[pos] ?? item.weight };
      }),
    );
    toast("Win chances balanced to exactly 100.0%.");
  };

  const handleRemovePrizeSegment = useCallback(
    (index: number) => {
      if (draftPrizes.length <= 2) {
        toast({ message: "The 3D Wheel requires at least 2 prize segments.", variant: "warning" });
        return;
      }
      setConfirmRemoveIdx(index);
      setConfirmAction("remove-wedge");
    },
    [draftPrizes.length, toast],
  );

  const executeRemoveWedge = useCallback(() => {
    if (confirmRemoveIdx === null) return;
    setDraftPrizes((prev) => prev.filter((_, idx) => idx !== confirmRemoveIdx));
    setConfirmAction(null);
    setConfirmRemoveIdx(null);
    toast("Wedge removed from draft. Sync Wheel to apply changes.");
  }, [confirmRemoveIdx, toast]);

  const executeDiscardPrizes = useCallback(() => {
    setDraftPrizes(
      prizes.map((p) => ({
        ...p,
        rewardType: p.rewardType ?? "cash",
        wheelSlots: clampWheelSlots(p.wheelSlots ?? 1),
      })),
    );
    setWeightTextDrafts({});
    setWedgeErrors({});
    setConfirmAction(null);
    toast({ message: "Unsaved prize pool edits discarded.", variant: "info" });
  }, [prizes, toast]);

  const handleRequestSyncWheel = useCallback(() => {
    if (draftPrizes.length < 2) {
      toast({
        message: "Add at least 2 prize segments before syncing the wheel.",
        variant: "warning",
      });
      return;
    }

    const nextErrors: WedgeErrorMap = {};
    let firstErrorSummary: string | null = null;

    for (let i = 0; i < draftPrizes.length; i++) {
      const p = draftPrizes[i];
      if (!p) continue;
      const parsed = adminPrizeWedgeSchema.safeParse({
        id: p.id,
        rewardType: p.rewardType ?? "cash",
        tierName: p.tierName.en,
        label: p.label.en,
        amountPhp: p.amountPhp,
        weight: p.weight,
        stockRemaining: p.stockRemaining,
        wheelSlots: clampWheelSlots(p.wheelSlots ?? 1),
        color: p.color,
        isActive: p.isActive,
      });

      if (!parsed.success) {
        const fieldMap: Partial<Record<WedgeFieldErrorKey, string>> = {};
        for (const issue of parsed.error.issues) {
          const key = issue.path[0] as WedgeFieldErrorKey | undefined;
          if (key && !fieldMap[key]) {
            fieldMap[key] = issue.message;
          }
          if (!firstErrorSummary) {
            firstErrorSummary = `Wedge #${i + 1}: ${issue.message}`;
          }
        }
        nextErrors[p.id] = fieldMap;
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setWedgeErrors(nextErrors);
      toast({
        message: firstErrorSummary ?? "Please fix the highlighted prize wedge fields.",
        variant: "error",
      });
      return;
    }

    const activeWeighted = draftPrizes.filter((p) => p.isActive && p.weight > 0);
    if (activeWeighted.length === 0) {
      toast({
        message: "At least one active wedge must have a Win Chance greater than 0%.",
        variant: "error",
      });
      return;
    }

    setWedgeErrors({});
    setConfirmAction("sync-wheel");
  }, [draftPrizes, toast]);

  const handleSavePrizePool = useCallback(async () => {
    setIsSaving(true);
    setConfirmAction(null);
    try {
      const res = await saveAdminPrizePoolAction(draftPrizes, event.id || undefined);
      if (res.ok) {
        setDraftPrizes(res.data);
        setWeightTextDrafts({});
        setWedgeErrors({});
        await Promise.all([refreshPublicEventState(), onUpdated()]);
        toast("Prize pool saved and synced to the live 3D wheel!");
      } else {
        toast({ message: res.error, variant: "error" });
      }
    } catch {
      toast({ message: "Network error while syncing wheel. Please try again.", variant: "error" });
    } finally {
      setIsSaving(false);
    }
  }, [draftPrizes, event.id, refreshPublicEventState, onUpdated, toast]);

  const addWedgeMenuItems: readonly DropdownMenuItem[] = [
    {
      id: "add-cash",
      label: "Cash / GCash Prize (₱)",
      icon: Banknote,
      onSelect: () => handleAddPrizeByType("cash"),
    },
    {
      id: "add-item",
      label: "Object / Gift Item",
      icon: Gift,
      onSelect: () => handleAddPrizeByType("item"),
    },
    {
      id: "add-try-again",
      label: "Try Again (Free Re-Spin)",
      icon: RotateCcw,
      onSelect: () => handleAddPrizeByType("try_again"),
    },
    {
      id: "add-no-prize",
      label: "Better Luck Next Time",
      icon: Sparkles,
      onSelect: () => handleAddPrizeByType("no_prize"),
    },
  ];

  const mobileTabs: readonly SegmentedTabItem<MobileSubView>[] = [
    { id: "prizes", label: "Prize Pool", count: draftPrizes.length },
    { id: "preview", label: "Live Preview" },
  ];

  return (
    <div className="@container flex flex-col gap-3 xl:min-h-0 xl:flex-1 xl:gap-3.5">
      {/* TOP ODDS & BUDGET GUARDRAILS STRIP (Compact Mobile & Tablet Friendly) */}
      <SculptedCard padding="sm" className="shrink-0">
        <div className="flex flex-col gap-2 @3xl:flex-row @3xl:items-center @3xl:justify-between">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <StatusBadge variant="gold" size="sm" dot className="sm:h-8 sm:px-3 sm:text-[11px]">
              {totalVisualWedges > activeDraftPrizes.length
                ? `${activeDraftPrizes.length} Active · ${totalVisualWedges} Slots`
                : `${activeDraftPrizes.length} Active`}
            </StatusBadge>
            <StatusBadge
              variant={isBalanced100 ? "success" : "warning"}
              size="sm"
              dot
              className="sm:h-8 sm:px-3 sm:text-[11px]"
            >
              {totalChanceDisplay}% Chance
            </StatusBadge>
            {!isBalanced100 && activeDraftPrizes.length > 0 && (
              <Tooltip
                side="bottom"
                content="Rescales all active wedge win chances proportionally so they add up to exactly 100%."
              >
                <Button variant="cmsPill" size="sm" onClick={handleAutoBalance100}>
                  <Scale className="h-3.5 w-3.5 text-[#fbcfe8]" />
                  <span>Balance 100%</span>
                </Button>
              </Tooltip>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 text-[11px] sm:flex sm:flex-wrap sm:items-center sm:gap-x-4 sm:gap-y-1 sm:text-xs">
            <div className="flex min-w-0 items-center gap-1 rounded-xl border border-white/10 bg-black/25 px-2.5 py-1 sm:border-0 sm:bg-transparent sm:p-0">
              <span className="truncate text-white/65">EV/Spin:</span>
              <strong className="shrink-0 font-mono-tech text-[#fbcfe8]">
                {formatPesos(expectedValuePhp)}
              </strong>
              <InfoTooltip content="Weighted average cash payout per spin across active cash wedges." />
            </div>

            <div className="flex min-w-0 items-center gap-1 rounded-xl border border-white/10 bg-black/25 px-2.5 py-1 sm:border-0 sm:bg-transparent sm:p-0">
              <span className="truncate text-white/65">Stock:</span>
              <strong
                className={`shrink-0 font-mono-tech ${
                  event.budgetCapPhp > 0 && finiteLiabilityPhp > event.budgetCapPhp
                    ? "text-rose-300"
                    : "text-emerald-300"
                }`}
              >
                {formatPesos(finiteLiabilityPhp)}
              </strong>
              <span className="hidden text-white/45 sm:inline">
                / Cap {formatPesos(event.budgetCapPhp)}
              </span>
              {event.budgetCapPhp > 0 && finiteLiabilityPhp > event.budgetCapPhp && (
                <span className="hidden rounded-full bg-rose-500/20 px-1.5 py-0.5 font-mono-tech text-[9px] font-bold text-rose-200 sm:inline">
                  Over cap
                </span>
              )}
              <InfoTooltip content="Total peso liability of finite cash tiers vs. this event's Budget Cap." />
            </div>
          </div>
        </div>

        {/* Dual Progress Bars: Win Chance Distribution + Stock vs. Budget Cap */}
        <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-3">
          <div>
            <div className="mb-1 flex items-center justify-between text-[10px] font-medium text-white/55">
              <span>Odds Mix</span>
              <span className="font-mono-tech text-white/75">{totalChanceDisplay}%</span>
            </div>
            <div className="flex h-2 w-full overflow-hidden rounded-full bg-black/50 p-0.5">
              {activeDraftPrizes.map((prize) => {
                const effPct = totalWeight > 0 ? (prize.weight / totalWeight) * 100 : 0;
                if (effPct <= 0) return null;
                return (
                  <div
                    key={prize.id}
                    style={{ width: `${effPct}%`, backgroundColor: prize.color }}
                    title={`${prize.label.en || prize.tierName.en || "Wedge"} — ${effPct.toFixed(1)}% chance`}
                    className="h-full min-w-[4px] transition-all first:rounded-l-full last:rounded-r-full"
                  />
                );
              })}
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between text-[10px] font-medium text-white/55">
              <span>Stock vs. Budget Cap</span>
              <span
                className={`font-mono-tech ${
                  event.budgetCapPhp > 0 && finiteLiabilityPhp > event.budgetCapPhp
                    ? "text-rose-300"
                    : "text-emerald-300"
                }`}
              >
                {event.budgetCapPhp > 0
                  ? `${Math.round((finiteLiabilityPhp / event.budgetCapPhp) * 100)}%`
                  : "No cap"}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-black/50 p-0.5">
              <div
                className={`h-full w-full origin-left rounded-full transition-transform duration-300 ${
                  event.budgetCapPhp > 0 && finiteLiabilityPhp > event.budgetCapPhp
                    ? "bg-gradient-to-r from-amber-400 to-rose-400"
                    : "bg-gradient-to-r from-emerald-400 to-[#fbcfe8]"
                }`}
                style={{
                  transform: `scaleX(${
                    event.budgetCapPhp > 0
                      ? Math.min(1, Math.max(0, finiteLiabilityPhp / event.budgetCapPhp))
                      : finiteLiabilityPhp > 0
                        ? 1
                        : 0
                  })`,
                }}
              />
            </div>
          </div>
        </div>
      </SculptedCard>

      {/* Mobile/Tablet Portrait View Switcher (< @4xl) */}
      <div className="flex w-full shrink-0 items-center @4xl:hidden">
        <SegmentedTabs
          items={mobileTabs}
          activeId={mobileView}
          onChange={setMobileView}
          ariaLabel="Wheel editor and preview switcher"
          fullWidth
          className="w-full"
        />
      </div>

      {/* 12-COL SPLIT: 7-Col Prize Pool Editor + 5-Col Inline Live Preview Wheel */}
      <div className="flex flex-col gap-4 @4xl:grid @4xl:grid-cols-12 @4xl:gap-4 xl:min-h-0 xl:flex-1 xl:grid-rows-[minmax(0,1fr)] xl:gap-5">
        <div
          className={`${
            mobileView === "prizes" ? "flex flex-col" : "hidden"
          } @4xl:col-span-7 @4xl:flex @4xl:min-h-0 @4xl:flex-col`}
        >
          <SculptedCard className="flex flex-col xl:h-full xl:min-h-0">
            <SculptedCardHeader
              icon={Disc}
              iconVariant="gold"
              title="3D Wheel Prize Pool"
              subtitle="Wedges, odds, colors & stock"
              tooltip="Each active item renders on the 3D wheel. Win Chance % sets its probability; Wheel Qty places copies on opposite sides sharing one stock."
              action={
                <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:items-center">
                  {hasPrizeChanges && (
                    <Tooltip
                      content="Discard unsaved prize pool edits"
                      className="w-full sm:w-auto"
                    >
                      <Button
                        variant="dangerPill"
                        size="sm"
                        fullWidth
                        className="sm:w-auto"
                        disabled={isSaving}
                        onClick={() => setConfirmAction("discard-prizes")}
                      >
                        <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                        <span>Discard</span>
                      </Button>
                    </Tooltip>
                  )}

                  <DropdownMenu
                    align="right"
                    ariaLabel="Add wheel wedge by reward type"
                    items={addWedgeMenuItems}
                    menuWidthClass="w-56"
                    className="w-full sm:w-auto"
                    trigger={() => (
                      <span
                        className={buttonVariants({
                          variant: "cmsPill",
                          size: "sm",
                          fullWidth: true,
                        })}
                      >
                        <Plus className="h-3.5 w-3.5 shrink-0 text-[#fbcfe8]" />
                        <span>Add Wedge</span>
                      </span>
                    )}
                  />

                  <Button
                    variant="cmsPrimary"
                    size="sm"
                    fullWidth
                    loading={isSaving}
                    className={hasPrizeChanges ? "col-span-2 sm:col-span-1 sm:w-auto" : "sm:w-auto"}
                    disabled={isSaving}
                    onClick={handleRequestSyncWheel}
                  >
                    {!isSaving && <Save className="h-3.5 w-3.5 shrink-0" />}
                    <span>{isSaving ? "Syncing" : "Sync Wheel"}</span>
                  </Button>
                </div>
              }
            />

            <ScrollArea
              maxHeightClass="max-h-[500px] xl:max-h-none"
              className="min-h-0 flex-1 space-y-3 pr-1"
            >
              {draftPrizes.length === 0 && (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/15 bg-black/20 px-6 py-12 text-center">
                  <Disc className="mb-3 h-7 w-7 text-[#fbcfe8]/80" />
                  <p className="text-sm font-bold text-white">No wheel wedges configured yet</p>
                  <p className="mt-1 max-w-xs text-xs leading-relaxed text-white/60">
                    Click <strong className="text-white">Add Wedge</strong> above to add at least 2
                    prize segments and watch the live preview update on the right.
                  </p>
                </div>
              )}

              {draftPrizes.map((prize, idx) => {
                const rewardType: PrizeRewardType = prize.rewardType ?? "cash";
                const effectivePct =
                  prize.isActive && prize.weight > 0
                    ? ((prize.weight / totalWeight) * 100).toFixed(1)
                    : "0.0";
                const rowErrors = wedgeErrors[prize.id];
                const hasRowError = Boolean(rowErrors && Object.keys(rowErrors).length > 0);
                const weightDisplayValue =
                  weightTextDrafts[prize.id] ?? (prize.weight > 0 ? String(prize.weight) : "");

                return (
                  <article
                    key={prize.id}
                    className={`rounded-2xl border p-3.5 transition-colors ${
                      hasRowError
                        ? "border-rose-400/65 bg-rose-950/20"
                        : prize.isActive
                          ? "border-white/15 bg-black/35 hover:border-white/28"
                          : "border-white/8 bg-black/20 opacity-60"
                    }`}
                  >
                    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                      <div className="flex shrink-0 items-center justify-between gap-2 sm:justify-start">
                        <div className="flex items-center gap-2">
                          <Switch
                            size="control"
                            checked={prize.isActive}
                            ariaLabel={`Toggle ${prize.tierName.en || "wedge"}`}
                            onChange={(checked) =>
                              handlePrizeFieldChange(idx, { isActive: checked }, "amountPhp")
                            }
                          />

                          <ColorPicker
                            value={prize.color}
                            ariaLabel={`${prize.tierName.en || "Wedge"} color`}
                            onChange={(hex) => handlePrizeFieldChange(idx, { color: hex })}
                          />

                          <StatusBadge
                            variant="gold"
                            size="control"
                            className="min-w-[4.5rem] justify-center"
                          >
                            {effectivePct}%
                          </StatusBadge>

                          {clampWheelSlots(prize.wheelSlots ?? 1) > 1 && (
                            <StatusBadge variant="info" size="control" className="px-2">
                              {clampWheelSlots(prize.wheelSlots ?? 1)}×
                            </StatusBadge>
                          )}
                        </div>

                        <Button
                          variant="dangerPill"
                          size="icon"
                          onClick={() => handleRemovePrizeSegment(idx)}
                          aria-label="Remove prize segment"
                          className="sm:hidden"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>

                      <div className="grid min-w-0 flex-1 grid-cols-1 gap-2.5 sm:grid-cols-12 sm:items-end">
                        <div className="min-w-0 sm:col-span-5">
                          <FormField
                            label="Tier Name"
                            tooltip="Short category badge shown under the prize on the 3D wheel and result card (e.g. Gold Tier, Grand Prize)."
                          >
                            <Input
                              inputSize="sm"
                              type="text"
                              maxLength={40}
                              hasError={Boolean(rowErrors?.tierName)}
                              value={prize.tierName.en}
                              aria-label="Tier name"
                              onChange={(e) =>
                                handlePrizeFieldChange(
                                  idx,
                                  {
                                    tierName: { en: e.target.value, fil: e.target.value },
                                  },
                                  "tierName",
                                )
                              }
                              placeholder="e.g. Gold Tier"
                              className="font-bold"
                            />
                          </FormField>
                        </div>

                        <div className="flex min-w-0 items-end gap-2 sm:col-span-7">
                          <div className="min-w-0 flex-1">
                            <FormField
                              label="Prize Label"
                              tooltip="Display title for this wedge shown on the Winners Board and prize reveal (e.g. ₱ 500 Cash Reward, Bluetooth Speaker)."
                            >
                              <Input
                                inputSize="sm"
                                type="text"
                                maxLength={60}
                                hasError={Boolean(rowErrors?.label)}
                                value={prize.label.en}
                                aria-label="Prize or object label"
                                onChange={(e) =>
                                  handlePrizeFieldChange(
                                    idx,
                                    {
                                      label: { en: e.target.value, fil: e.target.value },
                                    },
                                    "label",
                                  )
                                }
                                placeholder={
                                  rewardType === "item"
                                    ? "e.g. Bluetooth Speaker"
                                    : rewardType === "try_again"
                                      ? "e.g. Free Bonus Re-Spin"
                                      : rewardType === "no_prize"
                                        ? "e.g. Better Luck Next Time"
                                        : "e.g. ₱ 500 Cash Reward"
                                }
                              />
                            </FormField>
                          </div>

                          <Tooltip
                            content="Remove wedge"
                            side="left"
                            className="hidden shrink-0 sm:inline-flex"
                          >
                            <Button
                              variant="dangerPill"
                              size="icon"
                              onClick={() => handleRemovePrizeSegment(idx)}
                              aria-label="Remove prize segment"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </Tooltip>
                        </div>
                      </div>
                    </div>

                    <div className="mt-2.5 grid grid-cols-1 gap-2.5 border-t border-white/10 pt-2.5 sm:grid-cols-12">
                      <div className="sm:col-span-5">
                        <FormField
                          label="Reward Type"
                          tooltip="Choose Cash (₱), Object/Gift Item, Free Re-Spin (Try Again), or Better Luck Next Time."
                        >
                          <DropdownSelect
                            size="sm"
                            value={rewardType}
                            options={REWARD_TYPE_OPTIONS}
                            onChange={(val) => handleRewardTypeChange(idx, val)}
                            ariaLabel="Segment reward type"
                          />
                        </FormField>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5 sm:col-span-7">
                        <FormField
                          label={
                            rewardType === "cash"
                              ? "Cash Amount"
                              : rewardType === "item"
                                ? "Item Value"
                                : "Outcome Rule"
                          }
                          error={rowErrors?.amountPhp ?? null}
                        >
                          {rewardType === "try_again" ? (
                            <div className="flex h-9 items-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-500/12 px-3 font-mono-tech text-xs font-bold text-amber-300">
                              <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                              <span className="truncate">Free Re-Spin</span>
                            </div>
                          ) : rewardType === "no_prize" ? (
                            <div className="flex h-9 items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.06] px-3 font-mono-tech text-xs font-bold text-white/70">
                              <Sparkles className="h-3.5 w-3.5 shrink-0" />
                              <span className="truncate">No Payout</span>
                            </div>
                          ) : (
                            <Input
                              inputSize="sm"
                              type="text"
                              inputMode="numeric"
                              maxLength={7}
                              hasError={Boolean(rowErrors?.amountPhp)}
                              prefixNode="₱"
                              value={prize.amountPhp > 0 ? String(prize.amountPhp) : ""}
                              placeholder="e.g. 250"
                              aria-label="Peso amount"
                              onChange={(e) => {
                                const digits = sanitizeIntegerInput(e.target.value, 7);
                                handlePrizeFieldChange(
                                  idx,
                                  {
                                    amountPhp: Math.min(1_000_000, digits ? Number(digits) : 0),
                                  },
                                  "amountPhp",
                                );
                              }}
                              className="font-mono-tech font-bold text-[#fbcfe8]"
                            />
                          )}
                        </FormField>

                        <FormField
                          label="Wheel Qty"
                          tooltip="Copies of this prize displayed on opposite/spaced sides of the wheel without duplicating stock or odds."
                          error={rowErrors?.wheelSlots ?? null}
                        >
                          <DropdownSelect
                            size="sm"
                            value={String(clampWheelSlots(prize.wheelSlots ?? 1))}
                            options={WHEEL_SLOTS_OPTIONS}
                            onChange={(val) =>
                              handlePrizeFieldChange(
                                idx,
                                { wheelSlots: clampWheelSlots(val) },
                                "wheelSlots",
                              )
                            }
                            ariaLabel="Wheel copies quantity"
                          />
                        </FormField>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5 sm:col-span-12">
                        <FormField
                          label="Win Chance"
                          tooltip="Total win probability for this prize across all its wheel copies. Use Balance 100% to normalize."
                          error={rowErrors?.weight ?? null}
                        >
                          <Input
                            inputSize="sm"
                            type="text"
                            inputMode="decimal"
                            maxLength={6}
                            hasError={Boolean(rowErrors?.weight)}
                            suffixNode="%"
                            value={weightDisplayValue}
                            placeholder="e.g. 25"
                            aria-label="Win chance percentage"
                            onChange={(e) => {
                              const cleaned = sanitizePercentInput(e.target.value);
                              const numericVal = Number(cleaned);
                              const clampedStr =
                                cleaned && Number.isFinite(numericVal) && numericVal > 100
                                  ? "100"
                                  : cleaned;
                              setWeightTextDrafts((prev) => ({
                                ...prev,
                                [prize.id]: clampedStr,
                              }));
                              handlePrizeFieldChange(
                                idx,
                                {
                                  weight:
                                    clampedStr && Number.isFinite(Number(clampedStr))
                                      ? Math.min(100, Math.max(0, Number(clampedStr)))
                                      : 0,
                                },
                                "weight",
                              );
                            }}
                            onBlur={() => {
                              setWeightTextDrafts((prev) => {
                                const next = { ...prev };
                                delete next[prize.id];
                                return next;
                              });
                            }}
                            className="font-mono-tech font-bold text-white"
                          />
                        </FormField>

                        <FormField
                          label="Stock Limit"
                          tooltip="Max total winners for this prize. Leave blank for unlimited stock."
                          error={rowErrors?.stockRemaining ?? null}
                        >
                          <Input
                            inputSize="sm"
                            type="text"
                            inputMode="numeric"
                            maxLength={6}
                            hasError={Boolean(rowErrors?.stockRemaining)}
                            placeholder="Unlimited"
                            value={prize.stockRemaining ?? ""}
                            aria-label="Remaining stock limit"
                            onChange={(e) => {
                              const digits = sanitizeIntegerInput(e.target.value, 6);
                              if (digits === "") {
                                handlePrizeFieldChange(
                                  idx,
                                  {
                                    stockTotal: null,
                                    stockRemaining: null,
                                  },
                                  "stockRemaining",
                                );
                              } else {
                                const parsed = Math.min(100_000, Math.max(0, Number(digits)));
                                handlePrizeFieldChange(
                                  idx,
                                  {
                                    stockTotal: Math.max(parsed, prize.stockTotal ?? parsed),
                                    stockRemaining: parsed,
                                  },
                                  "stockRemaining",
                                );
                              }
                            }}
                            className="font-mono-tech font-bold text-emerald-300"
                          />
                        </FormField>
                      </div>
                    </div>

                    {(rowErrors?.tierName || rowErrors?.label) && (
                      <p role="alert" className="mt-2 text-[11px] font-semibold text-rose-300">
                        {rowErrors.tierName ?? rowErrors.label}
                      </p>
                    )}
                  </article>
                );
              })}
            </ScrollArea>
          </SculptedCard>
        </div>

        {/* RIGHT 5 COLS: Always-Visible Inline Live Preview Wheel */}
        <aside
          className={`${
            mobileView === "preview" ? "flex flex-col" : "hidden"
          } @4xl:col-span-5 @4xl:flex @4xl:min-h-0 @4xl:flex-col`}
        >
          <WheelLivePreviewCard
            eventTitle={event.content.title.en || "Untitled Event"}
            prizes={draftPrizes}
          />
        </aside>
      </div>

      {/* Confirmation Modals */}
      <ConfirmModal
        open={confirmAction === "sync-wheel"}
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => void handleSavePrizePool()}
        title="Sync 3D Wheel Segments"
        description="This will update the live 3D Prize Wheel for this event with your draft wedges, colors, odds, and stock limits."
        icon={Disc}
        confirmLabel="Sync Wheel"
        isLoading={isSaving}
      />

      <ConfirmModal
        open={confirmAction === "remove-wedge"}
        onCancel={() => {
          setConfirmAction(null);
          setConfirmRemoveIdx(null);
        }}
        onConfirm={executeRemoveWedge}
        title="Remove Wheel Wedge"
        description={
          confirmRemoveIdx !== null
            ? `Remove "${draftPrizes[confirmRemoveIdx]?.tierName.en || "this wedge"}" from your draft? Sync Wheel to finalize.`
            : "Remove this wedge?"
        }
        icon={Trash2}
        tone="danger"
        confirmLabel="Remove Wedge"
      />

      <ConfirmModal
        open={confirmAction === "discard-prizes"}
        onCancel={() => setConfirmAction(null)}
        onConfirm={executeDiscardPrizes}
        title="Discard Prize Pool Draft"
        description="Revert all unsaved edits in the Prize Pool back to the saved state?"
        icon={RotateCcw}
        tone="danger"
        confirmLabel="Discard Draft"
      />
    </div>
  );
}
