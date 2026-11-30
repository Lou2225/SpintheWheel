"use client";

import { Button, buttonVariants } from "@/components/ui/button";
import { ColorPicker } from "@/components/ui/color-picker";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { DatePicker, type DatePickerPreset } from "@/components/ui/date-picker";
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
import { Switch, SwitchRow } from "@/components/ui/switch";
import { type SegmentedTabItem, SegmentedTabs } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { InfoTooltip, Tooltip } from "@/components/ui/tooltip";
import { saveAdminPrizePoolAction, updateAdminEventConfigAction } from "@/features/admin/actions";
import { WheelLivePreviewModal } from "@/features/admin/wheel-live-preview-modal";
import type {
  DynamicEventConfig,
  PrizeRewardType,
  PrizeTierItem,
} from "@/features/spin/server-store";
import { useStageDirector } from "@/features/spin/stage-director-context";
import { playUiTap } from "@/lib/audio/sound-effects";
import { formatPesos } from "@/lib/format";
import { normalizePrizePercentages } from "@/lib/spin-math";
import {
  Banknote,
  Disc,
  Eye,
  Gift,
  Plus,
  RotateCcw,
  Save,
  Scale,
  Sliders,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useCallback, useState } from "react";

const END_DATE_PRESETS: readonly DatePickerPreset[] = [
  { label: "+7d", offsetDays: 7 },
  { label: "+30d", offsetDays: 30 },
  { label: "No end date", offsetDays: null },
];

function isoToCalendarDate(iso: string | undefined | null): string {
  if (!iso) return "";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return "";
  const y = parsed.getFullYear();
  const m = String(parsed.getMonth() + 1).padStart(2, "0");
  const d = String(parsed.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

interface EventPrizesPanelProps {
  event: DynamicEventConfig;
  prizes: readonly PrizeTierItem[];
  onUpdated: () => Promise<void>;
}

type MobileSubView = "prizes" | "config";

const EVENT_STATUS_OPTIONS: readonly DropdownOption<DynamicEventConfig["status"]>[] = [
  {
    value: "live",
    label: "LIVE — Accepting Spins",
    description: "Guests can register and spin the 3D Wheel",
    badgeColor: "#10B981",
  },
  {
    value: "paused",
    label: "PAUSED — Spins Halted",
    description: "Registration and spins are temporarily paused",
    badgeColor: "#F59E0B",
  },
  {
    value: "draft",
    label: "DRAFT — Pre-Launch",
    description: "Organizer configuration mode",
    badgeColor: "#38BDF8",
  },
  {
    value: "ended",
    label: "ENDED — Concluded",
    description: "Read-only Winners Board remains accessible",
    badgeColor: "#F43F5E",
  },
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
 * Module 02 — Wheel Prizes & Event Configuration (`/admin`):
 * - Mobile (`< xl`): Switches seamlessly via `<SegmentedTabs />` between `Prize Pool` (default) and `Event Config`
 * - Desktop (`xl+`): Clean 4-Col Event Configuration + 8-Col 3D Wheel Prize Pool Editor
 * - Supports 4 reward types (`cash`, `item`, `try_again`, `no_prize`) & direct percentage win chances (`%`)
 */
export function EventPrizesPanel({ event, prizes, onUpdated }: EventPrizesPanelProps) {
  const { refreshPublicEventState } = useStageDirector();
  const { toast } = useToast();

  const [mobileView, setMobileView] = useState<MobileSubView>("prizes");
  const [titleEn, setTitleEn] = useState(event.content.title.en);
  const [titleFil, setTitleFil] = useState(event.content.title.fil);
  const [subtitleEn, setSubtitleEn] = useState(event.content.subtitle.en);
  const [wallTitleEn, setWallTitleEn] = useState(event.content.wallTitle.en);
  const [status, setStatus] = useState<DynamicEventConfig["status"]>(event.status);
  const [budgetCapPhp, setBudgetCapPhp] = useState(event.budgetCapPhp);
  const [endsDate, setEndsDate] = useState(() => isoToCalendarDate(event.endsAtIso));
  const [showAmounts, setShowAmounts] = useState(event.settings.showAmounts);
  const [showGuardianField, setShowGuardianField] = useState(event.settings.showGuardianField);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);

  const [draftPrizes, setDraftPrizes] = useState<PrizeTierItem[]>(
    prizes.map((p) => ({ ...p, rewardType: p.rewardType ?? "cash" })),
  );
  const [isSaving, setIsSaving] = useState(false);

  // Confirmation modal state
  type ConfirmAction =
    | "save-config"
    | "sync-wheel"
    | "remove-wedge"
    | "discard-config"
    | "discard-prizes"
    | null;
  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);
  const [confirmRemoveIdx, setConfirmRemoveIdx] = useState<number | null>(null);

  const normalizedInitialPrizes = prizes.map((p) => ({
    ...p,
    rewardType: p.rewardType ?? "cash",
  }));

  const hasConfigChanges =
    event.id === "" ||
    status !== event.status ||
    Number(budgetCapPhp) !== event.budgetCapPhp ||
    endsDate !== isoToCalendarDate(event.endsAtIso) ||
    titleEn !== event.content.title.en ||
    titleFil !== event.content.title.fil ||
    subtitleEn !== event.content.subtitle.en ||
    wallTitleEn !== event.content.wallTitle.en ||
    showAmounts !== event.settings.showAmounts ||
    showGuardianField !== event.settings.showGuardianField;

  const hasPrizeChanges = JSON.stringify(draftPrizes) !== JSON.stringify(normalizedInitialPrizes);

  const activeDraftPrizes = draftPrizes.filter((p) => p.isActive && p.weight > 0);
  const totalChanceRaw = activeDraftPrizes.reduce((sum, p) => sum + p.weight, 0);
  const totalChanceDisplay = Number(totalChanceRaw.toFixed(1));
  const isBalanced100 = Math.abs(totalChanceRaw - 100) < 0.15;
  const totalWeight = Math.max(1, totalChanceRaw);

  // Expected Cash Value (EV) per spin across active cash wedges
  const expectedValuePhp = Math.round(
    activeDraftPrizes.reduce(
      (sum, p) =>
        (p.rewardType ?? "cash") === "cash" ? sum + (p.weight / totalWeight) * p.amountPhp : sum,
      0,
    ),
  );

  // Total finite cash stock liability in PHP
  const finiteLiabilityPhp = draftPrizes
    .filter((p) => p.isActive && (p.rewardType ?? "cash") === "cash" && p.stockRemaining !== null)
    .reduce((sum, p) => sum + p.amountPhp * (p.stockRemaining ?? 0), 0);

  const handleSaveEventConfig = useCallback(async () => {
    setIsSaving(true);
    setConfirmAction(null);
    const endsAtIso = endsDate ? new Date(`${endsDate}T23:59:59+08:00`).toISOString() : "";
    const res = await updateAdminEventConfigAction(
      {
        status,
        budgetCapPhp: Number(budgetCapPhp) || 0,
        endsAtIso,
        content: {
          title: {
            en: titleEn.trim() || "Untitled Event",
            fil: titleFil.trim() || titleEn.trim() || "Untitled Event",
          },
          subtitle: { en: subtitleEn.trim(), fil: event.content.subtitle.fil || subtitleEn.trim() },
          wallTitle: {
            en: wallTitleEn.trim() || "Winners Board",
            fil: wallTitleEn.trim() || "Winners Board",
          },
          resultHeadline: event.content.resultHeadline,
        },
        settings: {
          ...event.settings,
          showAmounts,
          showGuardianField,
        },
      },
      event.id || undefined,
    );
    setIsSaving(false);

    if (res.ok) {
      await refreshPublicEventState();
      await onUpdated();
      toast("Event configuration saved and synced to the live 3D stage.");
    } else {
      toast({ message: res.error, variant: "error" });
    }
  }, [
    status,
    budgetCapPhp,
    endsDate,
    titleEn,
    titleFil,
    subtitleEn,
    wallTitleEn,
    showAmounts,
    showGuardianField,
    event,
    refreshPublicEventState,
    onUpdated,
    toast,
  ]);

  const handlePrizeFieldChange = (index: number, patch: Partial<PrizeTierItem>) => {
    setDraftPrizes((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item)),
    );
  };

  const handleRewardTypeChange = (index: number, nextType: PrizeRewardType) => {
    setDraftPrizes((prev) =>
      prev.map((item, idx) => {
        if (idx !== index) return item;
        if (nextType === "try_again") {
          return {
            ...item,
            rewardType: "try_again",
            amountPhp: 0,
            tierName: { en: "Try Again", fil: "Subukan Muli" },
            label: { en: "Free Bonus Re-Spin", fil: "Libreng Ikot Muli" },
            stockTotal: null,
            stockRemaining: null,
          };
        }
        if (nextType === "no_prize") {
          return {
            ...item,
            rewardType: "no_prize",
            amountPhp: 0,
            tierName: { en: "Consolation", fil: "Consolation" },
            label: { en: "Better Luck Next Time", fil: "Bawi sa Susunod" },
            stockTotal: null,
            stockRemaining: null,
          };
        }
        if (nextType === "item") {
          return {
            ...item,
            rewardType: "item",
            amountPhp: 0,
            tierName:
              item.tierName.en === "Try Again" || item.tierName.en === "Consolation"
                ? { en: "Gift Item", fil: "Gift Item" }
                : item.tierName,
            label:
              item.label.en.includes("₱") ||
              item.label.en === "Free Bonus Re-Spin" ||
              item.label.en === "Better Luck Next Time"
                ? { en: "Gift Voucher / Gadget", fil: "Gift Voucher / Gadget" }
                : item.label,
          };
        }
        return {
          ...item,
          rewardType: "cash",
          amountPhp: item.amountPhp > 0 ? item.amountPhp : 150,
          tierName:
            item.tierName.en === "Try Again" || item.tierName.en === "Consolation"
              ? { en: "Special Tier", fil: "Special Tier" }
              : item.tierName,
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
    if (activeIndices.length === 0) {
      return;
    }
    const balanced = normalizePrizePercentages(activeValues);
    setDraftPrizes((prev) =>
      prev.map((item, idx) => {
        const pos = activeIndices.indexOf(idx);
        if (pos === -1) return item;
        return { ...item, weight: balanced[pos] ?? item.weight };
      }),
    );
    toast("Win chances rescaled to total 100% while keeping your odds ratios.");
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

  const executeDiscardConfig = useCallback(() => {
    setTitleEn(event.content.title.en);
    setTitleFil(event.content.title.fil);
    setSubtitleEn(event.content.subtitle.en);
    setWallTitleEn(event.content.wallTitle.en);
    setStatus(event.status);
    setBudgetCapPhp(event.budgetCapPhp);
    setEndsDate(isoToCalendarDate(event.endsAtIso));
    setShowAmounts(event.settings.showAmounts);
    setShowGuardianField(event.settings.showGuardianField);
    setConfirmAction(null);
    toast({ message: "Unsaved event configuration edits discarded.", variant: "info" });
  }, [event, toast]);

  const executeDiscardPrizes = useCallback(() => {
    setDraftPrizes(prizes.map((p) => ({ ...p, rewardType: p.rewardType ?? "cash" })));
    setConfirmAction(null);
    toast({ message: "Unsaved 3D wheel prize pool edits discarded.", variant: "info" });
  }, [prizes, toast]);

  const handleSavePrizePool = useCallback(async () => {
    setIsSaving(true);
    setConfirmAction(null);
    const res = await saveAdminPrizePoolAction(draftPrizes, event.id || undefined);
    setIsSaving(false);
    if (res.ok) {
      setDraftPrizes(res.data);
      await refreshPublicEventState();
      await onUpdated();
      toast("Prize pool saved! The 3D Roulette Wheel segments have been updated live.");
    } else {
      toast({ message: res.error, variant: "error" });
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
    { id: "prizes", label: "Wheel Prizes", count: activeDraftPrizes.length },
    { id: "config", label: "Event Config" },
  ];

  return (
    <div className="flex flex-col gap-3.5 lg:min-h-0 lg:flex-1">
      {/* TOP LIVE WHEEL ODDS, PERCENTAGE BALANCE & BUDGET GUARDRAILS BAR */}
      <SculptedCard padding="sm" className="shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge variant="gold" size="control" dot>
              {activeDraftPrizes.length} Active Wedges
            </StatusBadge>
            <StatusBadge variant={isBalanced100 ? "success" : "warning"} size="control" dot>
              {totalChanceDisplay}% Total Chance
            </StatusBadge>
            {!isBalanced100 && (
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

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="text-white/65">EV / Spin:</span>
              <strong className="font-mono-tech text-[#fbcfe8]">
                {formatPesos(expectedValuePhp)}
              </strong>
              <InfoTooltip content="Weighted average cash payout per spin across active cash wedges." />
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-white/65">Cash Stock:</span>
              <strong className="font-mono-tech text-emerald-300">
                {formatPesos(finiteLiabilityPhp)}
              </strong>
              <span className="text-white/45">/ Cap {formatPesos(budgetCapPhp)}</span>
              <InfoTooltip content="Total peso liability of finite cash tiers vs. your Event Budget Cap." />
            </div>
          </div>
        </div>

        {/* Stacked Color-Coded Win Chance Distribution Bar */}
        <div className="mt-2.5 flex h-3 w-full overflow-hidden rounded-full bg-black/45 p-0.5">
          {activeDraftPrizes.map((prize) => {
            const effPct = (prize.weight / totalWeight) * 100;
            return (
              <Tooltip
                key={prize.id}
                side="bottom"
                className="h-full"
                content={`${prize.label.en} (${prize.tierName.en}) — ${effPct.toFixed(1)}% chance`}
              >
                <div
                  style={{
                    width: `${Math.max(4, effPct)}%`,
                    backgroundColor: prize.color,
                  }}
                  className="h-full w-full first:rounded-l-full last:rounded-r-full transition-colors"
                />
              </Tooltip>
            );
          })}
        </div>
      </SculptedCard>

      {/* Mobile-only View Switcher (< xl) so Prize Pool appears immediately above the fold */}
      <div className="flex shrink-0 items-center justify-between xl:hidden">
        <SegmentedTabs
          items={mobileTabs}
          activeId={mobileView}
          onChange={setMobileView}
          ariaLabel="Wheel Prizes sections"
        />
      </div>

      {/* MAIN 12-COLUMN RESPONSIVE GRID: 5-Col Event Config + 7-Col 3D Wheel Prize Pool (Viewport-Fitted Desktop Split) */}
      <div className="flex flex-col gap-4 lg:min-h-0 lg:flex-1 xl:grid xl:grid-cols-12 xl:grid-rows-[minmax(0,1fr)] xl:gap-5">
        {/* LEFT 5 COLS: Dynamic Event Configuration */}
        <div
          className={`${
            mobileView === "config" ? "flex flex-col lg:min-h-0 lg:flex-1" : "hidden"
          } xl:col-span-5 xl:flex xl:min-h-0 xl:flex-col`}
        >
          <SculptedCard className="flex flex-col lg:h-full lg:min-h-0">
            <SculptedCardHeader
              icon={Sliders}
              iconVariant="gold"
              title="Event Config"
              subtitle="Copy, status & budget"
              tooltip="Controls the public greeting copy, event status (LIVE, PAUSED, DRAFT, ENDED), and total prize budget cap."
              action={
                <div className="flex items-center gap-1.5">
                  {hasConfigChanges && (
                    <Tooltip content="Discard unsaved event config edits">
                      <Button
                        variant="dangerPill"
                        size="sm"
                        disabled={isSaving}
                        onClick={() => setConfirmAction("discard-config")}
                      >
                        <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                        <span>Discard</span>
                      </Button>
                    </Tooltip>
                  )}
                  <Button
                    variant="cmsPrimary"
                    size="sm"
                    disabled={isSaving}
                    onClick={() => setConfirmAction("save-config")}
                  >
                    <Save className="h-3.5 w-3.5 shrink-0" />
                    <span>Save</span>
                  </Button>
                </div>
              }
            />

            <ScrollArea maxHeightClass="max-h-none" className="min-h-0 flex-1 space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FormField
                  htmlFor="adm-event-status"
                  label="Event Lifecycle"
                  tooltip="Only LIVE events accept guest spins. PAUSED or ENDED events block spins while keeping the Winners Board readable."
                >
                  <DropdownSelect
                    id="adm-event-status"
                    value={status}
                    options={EVENT_STATUS_OPTIONS}
                    onChange={setStatus}
                    ariaLabel="Event lifecycle status"
                  />
                </FormField>

                <FormField
                  htmlFor="adm-budget"
                  label="Budget Cap"
                  tooltip="Target maximum prize pool in Philippine Pesos (PHP) for budget tracking."
                >
                  <Input
                    id="adm-budget"
                    type="number"
                    min={0}
                    step={500}
                    prefixNode="₱"
                    value={budgetCapPhp || ""}
                    placeholder="e.g. 5000"
                    onChange={(e) => setBudgetCapPhp(Math.max(0, Number(e.target.value) || 0))}
                    className="font-mono-tech font-bold text-[#fbcfe8]"
                  />
                </FormField>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FormField htmlFor="adm-title-en" label="Headline (English)">
                  <Input
                    id="adm-title-en"
                    type="text"
                    value={titleEn}
                    placeholder="e.g. Pasko 2026 Aguinaldo Wheel"
                    onChange={(e) => setTitleEn(e.target.value)}
                  />
                </FormField>

                <FormField htmlFor="adm-title-fil" label="Headline (Filipino)">
                  <Input
                    id="adm-title-fil"
                    type="text"
                    value={titleFil}
                    placeholder="Optional Filipino headline"
                    onChange={(e) => setTitleFil(e.target.value)}
                  />
                </FormField>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FormField htmlFor="adm-wall-title" label="Winners Board Title">
                  <Input
                    id="adm-wall-title"
                    type="text"
                    value={wallTitleEn}
                    placeholder="e.g. Wall of Blessings"
                    onChange={(e) => setWallTitleEn(e.target.value)}
                  />
                </FormField>

                <FormField htmlFor="adm-ends-at" label="Event End Date">
                  <DatePicker
                    value={endsDate}
                    onChange={setEndsDate}
                    placeholder="No end date"
                    ariaLabel="Event end date"
                    presets={END_DATE_PRESETS}
                  />
                </FormField>
              </div>

              <FormField htmlFor="adm-sub-en" label="Registration Subtitle">
                <Input
                  id="adm-sub-en"
                  type="text"
                  value={subtitleEn}
                  placeholder="e.g. Enter your details below to spin the 3D prize wheel."
                  onChange={(e) => setSubtitleEn(e.target.value)}
                />
              </FormField>

              <div className="grid grid-cols-1 gap-2.5 pt-0.5 sm:grid-cols-2">
                <SwitchRow
                  title="Show ₱ on Wall"
                  description="Public board"
                  checked={showAmounts}
                  onChange={setShowAmounts}
                />

                <SwitchRow
                  title="Guardian Field"
                  description="Optional input"
                  checked={showGuardianField}
                  onChange={setShowGuardianField}
                />
              </div>
            </ScrollArea>
          </SculptedCard>
        </div>

        {/* RIGHT 7 COLS: 3D Wheel Prize Pool Editor */}
        <div
          className={`${
            mobileView === "prizes" ? "flex flex-col lg:min-h-0 lg:flex-1" : "hidden"
          } xl:col-span-7 xl:flex xl:min-h-0 xl:flex-col`}
        >
          <SculptedCard className="flex flex-col lg:h-full lg:min-h-0">
            <SculptedCardHeader
              icon={Disc}
              iconVariant="gold"
              title="3D Wheel Prize Pool"
              subtitle="Wedges, odds, colors & stock"
              tooltip="Each active item renders on the 3D wheel. Win Chance % sets its probability of landing; Stock limits how many times it can be won."
              action={
                <div className="flex flex-wrap items-center gap-2">
                  {hasPrizeChanges && (
                    <Tooltip content="Discard unsaved prize pool edits">
                      <Button
                        variant="dangerPill"
                        size="sm"
                        disabled={isSaving}
                        onClick={() => setConfirmAction("discard-prizes")}
                      >
                        <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                        <span>Discard</span>
                      </Button>
                    </Tooltip>
                  )}

                  <Tooltip content="Preview your live wheel wedges & test-spin odds">
                    <Button
                      variant="cmsPill"
                      size="sm"
                      onClick={() => {
                        playUiTap();
                        setIsPreviewOpen(true);
                      }}
                    >
                      <Eye className="h-3.5 w-3.5 text-sky-300" />
                      <span>Preview</span>
                    </Button>
                  </Tooltip>

                  <DropdownMenu
                    align="right"
                    ariaLabel="Add wheel wedge by reward type"
                    items={addWedgeMenuItems}
                    menuWidthClass="w-56"
                    trigger={() => (
                      <span className={buttonVariants({ variant: "cmsPill", size: "sm" })}>
                        <Plus className="h-3.5 w-3.5 text-[#fbcfe8]" />
                        <span>Add Wedge</span>
                      </span>
                    )}
                  />

                  <Button
                    variant="cmsPrimary"
                    size="sm"
                    disabled={isSaving}
                    onClick={() => setConfirmAction("sync-wheel")}
                  >
                    <Save className="h-3.5 w-3.5 shrink-0" />
                    <span>Sync Wheel</span>
                  </Button>
                </div>
              }
            />

            <ScrollArea
              maxHeightClass="max-h-[540px] lg:max-h-none"
              className="min-h-0 flex-1 space-y-3"
            >
              {draftPrizes.length === 0 && (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/15 bg-black/20 px-6 py-12 text-center">
                  <Disc className="mb-3 h-7 w-7 text-[#fbcfe8]/80" />
                  <p className="text-sm font-bold text-white">No wheel wedges configured yet</p>
                  <p className="mt-1 max-w-xs text-xs leading-relaxed text-white/60">
                    Click <strong className="text-white">Add Wedge</strong> above to add at least 2
                    prize segments, then preview and sync your 3D wheel.
                  </p>
                </div>
              )}
              {draftPrizes.map((prize, idx) => {
                const rewardType: PrizeRewardType = prize.rewardType ?? "cash";
                const effectivePct =
                  prize.isActive && prize.weight > 0
                    ? ((prize.weight / totalWeight) * 100).toFixed(1)
                    : "0.0";

                return (
                  <article
                    key={prize.id}
                    className={`rounded-2xl border p-3.5 transition-colors ${
                      prize.isActive
                        ? "border-white/15 bg-black/35 hover:border-white/28"
                        : "border-white/8 bg-black/20 opacity-60"
                    }`}
                  >
                    {/* Row 1: Switch + Color + Effective Chance Pill + Tier Name + Prize Label + Delete */}
                    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                      <div className="flex shrink-0 items-center justify-between gap-2 sm:justify-start">
                        <div className="flex items-center gap-2">
                          <Switch
                            size="control"
                            checked={prize.isActive}
                            ariaLabel={`Toggle ${prize.tierName.en} wedge`}
                            onChange={(checked) =>
                              handlePrizeFieldChange(idx, { isActive: checked })
                            }
                          />

                          <ColorPicker
                            value={prize.color}
                            ariaLabel={`${prize.tierName.en} wedge color`}
                            onChange={(hex) => handlePrizeFieldChange(idx, { color: hex })}
                          />

                          <StatusBadge
                            variant="gold"
                            size="control"
                            className="min-w-[4.5rem] justify-center"
                          >
                            {effectivePct}%
                          </StatusBadge>
                        </div>

                        {/* Mobile-only delete button right-aligned */}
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

                      <div className="grid min-w-0 flex-1 grid-cols-1 gap-2 sm:grid-cols-12 sm:items-center">
                        {/* Tier Name */}
                        <div className="min-w-0 sm:col-span-5">
                          <Input
                            inputSize="sm"
                            type="text"
                            value={prize.tierName.en}
                            aria-label="Tier name"
                            onChange={(e) =>
                              handlePrizeFieldChange(idx, {
                                tierName: { en: e.target.value, fil: e.target.value },
                              })
                            }
                            placeholder="Tier Name (e.g. Gold Tier)"
                            className="font-bold"
                          />
                        </div>

                        {/* Prize / Object Name + Desktop Delete */}
                        <div className="flex min-w-0 items-center gap-2 sm:col-span-7">
                          <Input
                            inputSize="sm"
                            type="text"
                            value={prize.label.en}
                            aria-label="Prize or object label"
                            onChange={(e) =>
                              handlePrizeFieldChange(idx, {
                                label: { en: e.target.value, fil: e.target.value },
                              })
                            }
                            placeholder={
                              rewardType === "item"
                                ? "Object name (e.g. Earbuds)"
                                : rewardType === "try_again"
                                  ? "Try Again message"
                                  : rewardType === "no_prize"
                                    ? "Consolation message"
                                    : "Prize label (e.g. ₱ 500 Prize)"
                            }
                          />

                          <Tooltip content="Remove wedge" side="left">
                            <Button
                              variant="dangerPill"
                              size="icon"
                              onClick={() => handleRemovePrizeSegment(idx)}
                              aria-label="Remove prize segment"
                              className="hidden shrink-0 sm:inline-flex"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </Tooltip>
                        </div>
                      </div>
                    </div>

                    {/* Row 2: Reward Type Dropdown + Value/Outcome + Win Chance (%) + Stock Limit */}
                    <div className="mt-2.5 grid grid-cols-1 gap-2.5 border-t border-white/10 pt-2.5 sm:grid-cols-12">
                      {/* Reward Type Dropdown (4 cols) */}
                      <div className="sm:col-span-4">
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

                      {/* Amount / Outcome Details (3 cols) */}
                      <div className="sm:col-span-3">
                        <FormField
                          label={
                            rewardType === "cash"
                              ? "Cash Amount"
                              : rewardType === "item"
                                ? "Item Value"
                                : "Outcome Rule"
                          }
                          tooltip={
                            rewardType === "cash"
                              ? "Peso payout awarded to winner."
                              : rewardType === "item"
                                ? "Optional ₱ reference value for physical item."
                                : "Special non-payout wheel outcome."
                          }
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
                              type="number"
                              min={0}
                              step={50}
                              prefixNode="₱"
                              value={prize.amountPhp || ""}
                              placeholder="e.g. 250"
                              aria-label="Peso amount"
                              onChange={(e) =>
                                handlePrizeFieldChange(idx, {
                                  amountPhp: Math.max(0, Number(e.target.value) || 0),
                                })
                              }
                              className="font-mono-tech font-bold text-[#fbcfe8]"
                            />
                          )}
                        </FormField>
                      </div>

                      {/* Win Chance % (2.5 -> 3 cols) */}
                      <div className="grid grid-cols-2 gap-2.5 sm:col-span-5">
                        <FormField
                          label="Win Chance"
                          tooltip="Percentage chance of landing on this wedge. Use Balance 100% if your edits exceed or fall below 100%."
                        >
                          <Input
                            inputSize="sm"
                            type="number"
                            min={0}
                            max={100}
                            step="any"
                            suffixNode="%"
                            value={prize.weight || ""}
                            placeholder="e.g. 25"
                            aria-label="Win chance percentage"
                            onChange={(e) =>
                              handlePrizeFieldChange(idx, {
                                weight: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                              })
                            }
                            className="font-mono-tech font-bold text-white"
                          />
                        </FormField>

                        <FormField
                          label="Stock Limit"
                          tooltip="Max winners for this wedge. Leave blank for unlimited (∞)."
                        >
                          <Input
                            inputSize="sm"
                            type="number"
                            min={0}
                            placeholder="∞"
                            value={prize.stockRemaining ?? ""}
                            aria-label="Stock remaining"
                            onChange={(e) => {
                              const val = e.target.value.trim();
                              const num = val === "" ? null : Math.max(0, Number(val));
                              handlePrizeFieldChange(idx, {
                                stockRemaining: num,
                                stockTotal: num,
                              });
                            }}
                            className="font-mono-tech font-bold text-emerald-300 placeholder:text-emerald-300/60"
                          />
                        </FormField>
                      </div>
                    </div>
                  </article>
                );
              })}
            </ScrollArea>
          </SculptedCard>
        </div>
      </div>

      {/* ===== LIVE WHEEL PREVIEW MODAL ===== */}
      <WheelLivePreviewModal
        open={isPreviewOpen}
        onClose={() => setIsPreviewOpen(false)}
        eventTitle={titleEn.trim() || event.content.title.en}
        prizes={draftPrizes}
      />

      {/* ===== CONFIRMATION MODALS ===== */}
      <ConfirmModal
        open={confirmAction === "save-config"}
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => void handleSaveEventConfig()}
        title="Save Event Configuration"
        description="This will update the event headline, lifecycle status, budget cap, and display settings on the live 3D Guest Stage immediately."
        icon={Save}
        confirmLabel="Save & Apply"
        isLoading={isSaving}
      />

      <ConfirmModal
        open={confirmAction === "sync-wheel"}
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => void handleSavePrizePool()}
        title="Sync 3D Wheel Segments"
        description="This will rebuild the live 3D Roulette Wheel with your draft changes — new wedges, updated colors, win chances, and stock limits will take effect immediately for all guests."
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
            ? `Remove "${draftPrizes[confirmRemoveIdx]?.tierName.en ?? "this wedge"}" from the prize pool? This change is applied to your draft — Sync Wheel to finalize.`
            : "Remove this wedge?"
        }
        icon={Trash2}
        tone="danger"
        confirmLabel="Remove Wedge"
      />

      <ConfirmModal
        open={confirmAction === "discard-config"}
        onCancel={() => setConfirmAction(null)}
        onConfirm={executeDiscardConfig}
        title="Discard Event Config Changes"
        description="Revert all unsaved edits in Event Configuration (headlines, lifecycle status, budget cap, and toggles) back to the currently saved state?"
        icon={RotateCcw}
        tone="danger"
        confirmLabel="Discard Changes"
      />

      <ConfirmModal
        open={confirmAction === "discard-prizes"}
        onCancel={() => setConfirmAction(null)}
        onConfirm={executeDiscardPrizes}
        title="Discard Prize Pool Draft"
        description="Revert all unsaved edits in the 3D Wheel Prize Pool (added/removed wedges, colors, win chances, and stock limits) back to the live wheel configuration?"
        icon={RotateCcw}
        tone="danger"
        confirmLabel="Discard Draft"
      />
    </div>
  );
}
