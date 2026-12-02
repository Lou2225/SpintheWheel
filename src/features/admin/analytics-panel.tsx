"use client";

import { Button, buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  type DropdownMenuItem,
  type DropdownOption,
  DropdownSelect,
} from "@/components/ui/dropdown";
import { IconBadge } from "@/components/ui/icon-badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { SculptedCard } from "@/components/ui/sculpted-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { type SegmentedTabItem, SegmentedTabs } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { InfoTooltip } from "@/components/ui/tooltip";
import type {
  AdminParticipantRecord,
  AnalyticsSummary,
  AuditLogEntry,
  DynamicEventConfig,
  EventHistoryItem,
  InviteRecord,
  PrizeTierItem,
} from "@/features/spin/server-store";
import { playUiTap } from "@/lib/audio/sound-effects";
import { formatPesos } from "@/lib/format";
import { useReducedMotion } from "@/lib/perf/quality-tier";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  CalendarRange,
  Cpu,
  Disc,
  Download,
  FileJson,
  FileText,
  Gauge,
  Layers,
  Monitor,
  Plus,
  Send,
  Smartphone,
  Sparkles,
  Tablet,
  Trophy,
  Wallet,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState } from "react";

interface AnalyticsPanelProps {
  event: DynamicEventConfig;
  events: readonly EventHistoryItem[];
  prizes: readonly PrizeTierItem[];
  analytics: AnalyticsSummary;
  invites: readonly InviteRecord[];
  participants: readonly AdminParticipantRecord[];
  auditLogs: readonly AuditLogEntry[];
  onSwitchEvent: (eventId: string) => void;
  onCreateNewEvent: () => void;
  onNavigateTab: (
    tab: "analytics" | "event-prizes" | "invites" | "participants" | "settings",
  ) => void;
}

type TelemetryDeckTab = "distribution" | "performance" | "activity";

const RING_OUTER_R = 64;
const RING_INNER_R = 50;
const RING_OUTER_C = 2 * Math.PI * RING_OUTER_R;
const RING_INNER_C = 2 * Math.PI * RING_INNER_R;

/**
 * Module 01 — Futuristic Real-Time Telemetry & Analytics Overview (`/admin`):
 * - Event Scope Command Strip (switch events directly from Overview + Export Menu)
 * - 12-Col Futuristic HUD Hero: Concentric SVG Arc Gauge + Data-Driven Budget/Payout/Stock Matrix + Live Conversion Funnel
 * - 3-Tab Animated Analytics Deck: Prize Distribution & Fairness (Target vs. Actual %), 3D Device Tier Performance (`avgLoadMs`), and Live Activity Stream
 */
export function AnalyticsPanel({
  event,
  events,
  prizes,
  analytics,
  invites,
  participants,
  auditLogs,
  onSwitchEvent,
  onCreateNewEvent,
  onNavigateTab,
}: AnalyticsPanelProps) {
  const reducedMotion = useReducedMotion();
  const { toast } = useToast();
  const { funnel, budget, prizeDistribution, payoutCounts, deviceTierMetrics } = analytics;
  const [activeDeckTab, setActiveDeckTab] = useState<TelemetryDeckTab>("distribution");

  const budgetPct =
    budget.budgetCapPhp > 0
      ? Math.min(100, Math.round((budget.totalAwardedPhp / budget.budgetCapPhp) * 100))
      : 0;
  const conversionNum =
    funnel.invitesOpened > 0
      ? Math.min(100, (funnel.spinsCompleted / funnel.invitesOpened) * 100)
      : 0;
  const conversionDisplay = conversionNum.toFixed(1);

  const totalPayoutDecisions = Math.max(1, payoutCounts.sent + payoutCounts.pending);
  const sentRatioPct =
    payoutCounts.sent + payoutCounts.pending > 0
      ? Math.round((payoutCounts.sent / totalPayoutDecisions) * 100)
      : 0;

  const totalFiniteCap = useMemo(
    () =>
      prizes
        .filter((p) => p.isActive && p.stockTotal !== null)
        .reduce((sum, p) => sum + (p.stockTotal ?? 0), 0),
    [prizes],
  );
  const stockRemainPct =
    totalFiniteCap > 0
      ? Math.min(100, Math.round((budget.remainingStockFinite / totalFiniteCap) * 100))
      : 100;

  const activeWeightSum = useMemo(
    () => prizes.filter((p) => p.isActive && p.weight > 0).reduce((s, p) => s + p.weight, 0),
    [prizes],
  );
  const weightByPrizeId = useMemo(
    () => new Map(prizes.map((p) => [p.id, p.isActive ? p.weight : 0])),
    [prizes],
  );
  const totalWins = useMemo(
    () => prizeDistribution.reduce((sum, p) => sum + p.winCount, 0),
    [prizeDistribution],
  );
  const totalDeviceSessions = useMemo(
    () => deviceTierMetrics.reduce((sum, d) => sum + d.sessions, 0),
    [deviceTierMetrics],
  );

  // Combine recent spins + audit entries into a single live activity feed
  const liveFeedItems = useMemo(() => {
    const spinItems = participants.slice(0, 12).map((p) => ({
      id: `spin-${p.spinId}`,
      kind: "spin" as const,
      badge: p.payoutStatus === "sent" ? "PAID" : p.payoutStatus === "void" ? "VOID" : "WIN",
      title: `${p.displayName} won ${p.rewardType === "cash" ? formatPesos(p.amountPhp) : p.prizeLabel.en}`,
      subtitle: `${p.prizeTierName.en} · ${p.gcashMasked}`,
      atIso: p.spunAtIso,
      accentColor: p.prizeColor,
    }));
    const auditItems = auditLogs
      .filter((log) => !log.eventId || !event.id || log.eventId === event.id)
      .slice(0, 18)
      .map((log) => ({
        id: `audit-${log.id}`,
        kind: "audit" as const,
        badge: log.action.replace(/_/g, " ").slice(0, 16),
        title: log.summary,
        subtitle: "Admin audit event",
        atIso: log.atIso,
        accentColor: "#fbcfe8",
      }));
    return [...spinItems, ...auditItems]
      .sort((a, b) => new Date(b.atIso).getTime() - new Date(a.atIso).getTime())
      .slice(0, 24);
  }, [participants, auditLogs, event.id]);

  const handleExportCsv = () => {
    playUiTap();
    if (participants.length === 0) {
      toast({ message: "No participant spins to export for this event yet.", variant: "info" });
      return;
    }
    const headers = [
      "Spin ID",
      "Invite Code",
      "Participant Name",
      "Full GCash",
      "Prize Tier",
      "Amount PHP",
      "Payout Status",
      "Payout Ref",
      "Spun At",
    ];
    const rows = participants.map((p) => [
      p.spinId,
      p.inviteCode,
      `"${p.displayName.replaceAll('"', '""')}"`,
      p.gcashNumberFull,
      `"${p.prizeTierName.en.replaceAll('"', '""')}"`,
      p.amountPhp,
      p.payoutStatus,
      `"${p.payoutRef.replaceAll('"', '""')}"`,
      p.spunAtIso,
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `spin-report-${event.slug || "event"}-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast(`Exported ${participants.length} spin record(s) to CSV.`);
  };

  const handleExportJson = () => {
    playUiTap();
    const payload = {
      exportedAt: new Date().toISOString(),
      event: { id: event.id, title: event.content.title.en, status: event.status },
      analytics,
      participantsCount: participants.length,
      invitesCount: invites.length,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `telemetry-${event.slug || "event"}-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    toast("Exported telemetry snapshot JSON.");
  };

  const handleCopyBrief = async () => {
    playUiTap();
    const brief = [
      `TELEMETRY BRIEF — ${event.content.title.en || "Untitled Event"} (${event.status.toUpperCase()})`,
      `Verified Spins: ${funnel.spinsCompleted} (${conversionDisplay}% conversion from ${funnel.invitesOpened} opened)`,
      `Budget Awarded: ${formatPesos(budget.totalAwardedPhp)} / ${formatPesos(budget.budgetCapPhp)} (${budgetPct}%)`,
      `Payouts: ${payoutCounts.sent} sent (${formatPesos(budget.totalSentPhp)}) · ${payoutCounts.pending} pending (${formatPesos(budget.totalPendingPhp)})`,
      `Finite Stock Remaining: ${budget.remainingStockFinite} units`,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(brief);
      toast("Executive telemetry brief copied to clipboard.");
    } catch {
      toast({ message: "Unable to access clipboard.", variant: "error" });
    }
  };

  const exportItems: readonly DropdownMenuItem[] = [
    { id: "csv", label: "Export Participants CSV", icon: Download, onSelect: handleExportCsv },
    { id: "json", label: "Export Telemetry JSON", icon: FileJson, onSelect: handleExportJson },
    {
      id: "brief",
      label: "Copy Executive Brief",
      icon: FileText,
      dividerBefore: true,
      onSelect: () => void handleCopyBrief(),
    },
  ];

  const deckTabs: readonly SegmentedTabItem<TelemetryDeckTab>[] = [
    { id: "distribution", label: "Prize Fairness", icon: Disc, count: prizeDistribution.length },
    { id: "performance", label: "3D Perf & Tiers", icon: Cpu, count: totalDeviceSessions },
    { id: "activity", label: "Live Activity", icon: Activity, count: liveFeedItems.length },
  ];

  const funnelSteps = [
    {
      code: "01",
      label: "Invites Created",
      value: funnel.invitesCreated,
      rateLabel: "100%",
      pct: funnel.invitesCreated > 0 ? 100 : 0,
      color: "#38BDF8",
    },
    {
      code: "02",
      label: "Links Opened",
      value: funnel.invitesOpened,
      rateLabel:
        funnel.invitesCreated > 0
          ? `${Math.round((funnel.invitesOpened / funnel.invitesCreated) * 100)}%`
          : "0%",
      pct:
        funnel.invitesCreated > 0
          ? Math.min(100, Math.round((funnel.invitesOpened / funnel.invitesCreated) * 100))
          : 0,
      color: "#818CF8",
    },
    {
      code: "03",
      label: "Registered",
      value: funnel.entriesSubmitted,
      rateLabel:
        funnel.invitesOpened > 0
          ? `${Math.round((funnel.entriesSubmitted / funnel.invitesOpened) * 100)}%`
          : "0%",
      pct:
        funnel.invitesCreated > 0
          ? Math.min(100, Math.round((funnel.entriesSubmitted / funnel.invitesCreated) * 100))
          : 0,
      color: "#F59E0B",
    },
    {
      code: "04",
      label: "Spins Completed",
      value: funnel.spinsCompleted,
      rateLabel:
        funnel.entriesSubmitted > 0
          ? `${Math.round((funnel.spinsCompleted / funnel.entriesSubmitted) * 100)}%`
          : "0%",
      pct:
        funnel.invitesCreated > 0
          ? Math.min(100, Math.round((funnel.spinsCompleted / funnel.invitesCreated) * 100))
          : 0,
      color: "#10B981",
    },
  ];

  const outerOffset = RING_OUTER_C * (1 - conversionNum / 100);
  const innerOffset = RING_INNER_C * (1 - budgetPct / 100);
  const budgetStrokeColor = budgetPct >= 100 ? "#FB7185" : budgetPct >= 80 ? "#FBBF24" : "#34D399";

  return (
    <div className="@container space-y-4 sm:space-y-5">
      {/* =====================================================================
          TOP COMMAND SCOPE BAR: Event Selector + Telemetry Export + Quick Open
         ===================================================================== */}
      <div className="flex flex-col gap-2.5 rounded-2xl border border-white/15 bg-white/[0.06] px-3 py-2.5 backdrop-blur-xl sm:flex-row sm:items-center sm:justify-between sm:px-4">
        <div className="flex w-full min-w-0 flex-1 items-center gap-2">
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/12 px-2.5 py-1 font-mono-tech text-[10px] font-bold tracking-wider text-emerald-300 uppercase">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
            <span>LIVE HUD</span>
          </span>

          {events.length > 0 ? (
            <div className="min-w-0 flex-1 sm:max-w-[260px]">
              <DropdownSelect
                size="sm"
                icon={CalendarRange}
                ariaLabel="Select event scope for analytics"
                value={event.id}
                onChange={onSwitchEvent}
                options={events.map(
                  (ev): DropdownOption<string> => ({
                    value: ev.id,
                    label: ev.titleEn || "Untitled Event",
                    description: `${ev.status.toUpperCase()} · ${ev.spinsCount} spins`,
                    badgeColor:
                      ev.status === "live"
                        ? "#10B981"
                        : ev.status === "ended"
                          ? "#F43F5E"
                          : ev.status === "paused"
                            ? "#F59E0B"
                            : "#38BDF8",
                  }),
                )}
              />
            </div>
          ) : (
            <span className="truncate text-xs font-semibold text-white/70">
              No events created yet
            </span>
          )}
        </div>

        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:shrink-0 sm:items-center">
          <DropdownMenu
            align="right"
            ariaLabel="Export analytics reports"
            menuWidthClass="w-52"
            items={exportItems}
            className="w-full sm:w-auto"
            trigger={() => (
              <span
                className={buttonVariants({
                  variant: "cmsPill",
                  size: "sm",
                  fullWidth: true,
                })}
              >
                <Download className="h-3.5 w-3.5 shrink-0 text-[#fbcfe8]" />
                <span>Export</span>
              </span>
            )}
          />

          {event.id ? (
            <Button
              variant="cmsPrimary"
              size="sm"
              fullWidth
              className="sm:w-auto"
              onClick={() => onNavigateTab("event-prizes")}
            >
              <span>Manage Event</span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0" />
            </Button>
          ) : (
            <Button
              variant="cmsPrimary"
              size="sm"
              fullWidth
              className="sm:w-auto"
              onClick={onCreateNewEvent}
            >
              <Plus className="h-3.5 w-3.5 shrink-0" />
              <span>Create First Event</span>
            </Button>
          )}
        </div>
      </div>

      {/* =====================================================================
          FUTURISTIC TELEMETRY HERO ROW (12-COL @5xl: Gauge | KPIs | Funnel)
         ===================================================================== */}
      <div className="grid grid-cols-1 gap-4 @3xl:grid-cols-2 @5xl:grid-cols-12 sm:gap-5">
        {/* CARD 1 (4 COLS): CONCENTRIC SVG RADIAL ARC GAUGE */}
        <SculptedCard
          variant="gold"
          padding="md"
          className="relative flex flex-col justify-between overflow-hidden @5xl:col-span-4"
        >
          {/* Subtle futuristic radial HUD glow */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-16 -right-16 h-44 w-44 rounded-full bg-[#fbcfe8]/12 blur-3xl"
          />

          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5">
                <h2 className="font-mono-tech text-[11px] font-bold tracking-[0.16em] text-[#fbcfe8] uppercase">
                  SPIN TELEMETRY
                </h2>
                <InfoTooltip content="Outer ring tracks Invite-to-Spin conversion %; inner ring tracks Budget Cap utilization %." />
              </div>
              <p className="mt-0.5 text-[11px] text-white/60">Conversion &amp; budget orbit</p>
            </div>
            <IconBadge icon={Gauge} variant="gold" size="sm" />
          </div>

          {/* Concentric SVG Dual-Arc Gauge */}
          <div className="relative my-3 flex items-center justify-center">
            <svg viewBox="0 0 160 160" className="h-40 w-40">
              <title>Spin conversion and budget utilization gauge</title>
              {/* Outer Track */}
              <circle
                cx="80"
                cy="80"
                r={RING_OUTER_R}
                fill="none"
                stroke="rgba(255,255,255,0.1)"
                strokeWidth="8"
              />
              {/* Outer Progress: Conversion % */}
              <motion.circle
                cx="80"
                cy="80"
                r={RING_OUTER_R}
                fill="none"
                stroke="#fbcfe8"
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={RING_OUTER_C}
                initial={{ strokeDashoffset: RING_OUTER_C }}
                animate={{ strokeDashoffset: outerOffset }}
                transition={{ duration: reducedMotion ? 0.05 : 0.85, ease: [0.22, 1, 0.36, 1] }}
                transform="rotate(-90 80 80)"
                style={{ filter: "drop-shadow(0 0 8px rgba(251,207,232,0.55))" }}
              />
              {/* Inner Track */}
              <circle
                cx="80"
                cy="80"
                r={RING_INNER_R}
                fill="none"
                stroke="rgba(255,255,255,0.08)"
                strokeWidth="6"
              />
              {/* Inner Progress: Budget % */}
              <motion.circle
                cx="80"
                cy="80"
                r={RING_INNER_R}
                fill="none"
                stroke={budgetStrokeColor}
                strokeWidth="6"
                strokeLinecap="round"
                strokeDasharray={RING_INNER_C}
                initial={{ strokeDashoffset: RING_INNER_C }}
                animate={{ strokeDashoffset: innerOffset }}
                transition={{ duration: reducedMotion ? 0.05 : 0.95, ease: [0.22, 1, 0.36, 1] }}
                transform="rotate(-90 80 80)"
              />
            </svg>

            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="font-display-condensed text-4xl font-bold leading-none text-white">
                {funnel.spinsCompleted}
              </span>
              <span className="mt-1 font-mono-tech text-[10px] font-bold tracking-widest text-[#fbcfe8] uppercase">
                {conversionDisplay}% CONV
              </span>
            </div>
          </div>

          {/* Legend & Mini Counters */}
          <div className="grid grid-cols-3 gap-1.5 border-t border-white/10 pt-3 text-center">
            <div className="rounded-xl bg-black/30 px-2 py-1.5">
              <p className="font-mono-tech text-xs font-bold text-white">{invites.length}</p>
              <p className="font-mono-tech text-[9px] text-white/50 uppercase">Invites</p>
            </div>
            <div className="rounded-xl bg-black/30 px-2 py-1.5">
              <p className="font-mono-tech text-xs font-bold text-sky-300">
                {funnel.invitesOpened}
              </p>
              <p className="font-mono-tech text-[9px] text-white/50 uppercase">Opened</p>
            </div>
            <div className="rounded-xl bg-black/30 px-2 py-1.5">
              <p className="font-mono-tech text-xs font-bold text-emerald-300">{budgetPct}%</p>
              <p className="font-mono-tech text-[9px] text-white/50 uppercase">Budget</p>
            </div>
          </div>
        </SculptedCard>

        {/* CARD 2 (4 COLS): REAL DATA-DRIVEN BUDGET, PAYOUTS & STOCK MATRIX */}
        <SculptedCard
          padding="none"
          className="flex flex-col divide-y divide-white/12 overflow-hidden @5xl:col-span-4"
        >
          {/* Cell 1: Budget Awarded vs Cap */}
          <div className="flex flex-1 flex-col justify-between p-4 sm:px-5">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 font-mono-tech text-[10px] font-bold tracking-widest text-white/75 uppercase">
                <Wallet className="h-3.5 w-3.5 text-[#fbcfe8]" />
                <span>BUDGET UTILIZATION</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  playUiTap();
                  onNavigateTab("event-prizes");
                }}
                className="inline-flex cursor-pointer items-center gap-0.5 font-mono-tech text-[10px] font-bold text-[#fbcfe8] hover:underline"
              >
                <span>Wheel</span>
                <ArrowUpRight className="h-3 w-3" />
              </button>
            </div>

            <div className="my-2 flex items-baseline justify-between gap-2">
              <span className="font-display-condensed text-3xl font-bold text-white">
                {formatPesos(budget.totalAwardedPhp)}
              </span>
              <span className="font-mono-tech text-[11px] font-bold text-white/55">
                {budget.budgetCapPhp > 0 ? `/ ${formatPesos(budget.budgetCapPhp)}` : "No cap set"}
              </span>
            </div>

            <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${budgetPct}%` }}
                transition={{ duration: reducedMotion ? 0.05 : 0.65 }}
                className={`h-full rounded-full ${
                  budgetPct >= 100
                    ? "bg-rose-400"
                    : budgetPct >= 80
                      ? "bg-amber-400"
                      : "bg-gradient-to-r from-[#fbcfe8] to-emerald-300"
                }`}
              />
            </div>
          </div>

          {/* Cell 2: Payout Fulfillment Queue */}
          <div className="flex flex-1 flex-col justify-between p-4 sm:px-5">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 font-mono-tech text-[10px] font-bold tracking-widest text-white/75 uppercase">
                <Send className="h-3.5 w-3.5 text-emerald-300" />
                <span>PAYOUT DISPATCH</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  playUiTap();
                  onNavigateTab("participants");
                }}
                className="inline-flex cursor-pointer items-center gap-0.5 font-mono-tech text-[10px] font-bold text-[#fbcfe8] hover:underline"
              >
                <span>Payouts</span>
                <ArrowUpRight className="h-3 w-3" />
              </button>
            </div>

            <div className="my-2 flex items-baseline justify-between gap-2">
              <div className="flex items-baseline gap-2">
                <span className="font-display-condensed text-3xl font-bold text-white">
                  {payoutCounts.sent}
                </span>
                <span className="font-mono-tech text-[11px] text-emerald-300">SENT</span>
              </div>
              <StatusBadge variant={payoutCounts.pending > 0 ? "warning" : "success"} dot>
                {payoutCounts.pending} pending
              </StatusBadge>
            </div>

            <div className="flex items-center justify-between gap-2 font-mono-tech text-[10px] text-white/60">
              <span>Sent {formatPesos(budget.totalSentPhp)}</span>
              <span>Queue {formatPesos(budget.totalPendingPhp)}</span>
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-amber-400/25">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${sentRatioPct}%` }}
                transition={{ duration: reducedMotion ? 0.05 : 0.65 }}
                className="h-full rounded-full bg-emerald-400"
              />
            </div>
          </div>

          {/* Cell 3: Active Wheel Stock */}
          <div className="flex flex-1 flex-col justify-between p-4 sm:px-5">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 font-mono-tech text-[10px] font-bold tracking-widest text-white/75 uppercase">
                <Layers className="h-3.5 w-3.5 text-sky-300" />
                <span>WHEEL STOCK CAPACITY</span>
              </span>
              <span className="font-mono-tech text-[10px] font-bold text-white/55">
                {prizes.filter((p) => p.isActive).length} ACTIVE WEDGES
              </span>
            </div>

            <div className="my-2 flex items-baseline justify-between gap-2">
              <span className="font-display-condensed text-3xl font-bold text-white">
                {totalFiniteCap > 0 ? budget.remainingStockFinite : "∞"}
              </span>
              <span className="font-mono-tech text-[11px] text-white/55">
                {totalFiniteCap > 0 ? `of ${totalFiniteCap} finite units` : "Unlimited stock"}
              </span>
            </div>

            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${stockRemainPct}%` }}
                transition={{ duration: reducedMotion ? 0.05 : 0.65 }}
                className="h-full rounded-full bg-sky-400"
              />
            </div>
          </div>
        </SculptedCard>

        {/* CARD 3 (4 COLS): STEP-BY-STEP CONVERSION FUNNEL HUD */}
        <SculptedCard
          padding="md"
          className="flex flex-col justify-between @3xl:col-span-2 @5xl:col-span-4"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5">
                <h2 className="font-mono-tech text-[11px] font-bold tracking-[0.16em] text-white uppercase">
                  CONVERSION FUNNEL
                </h2>
                <InfoTooltip content="Tracks invitees from invite generation through link open, registration, and completed spin." />
              </div>
              <p className="mt-0.5 text-[11px] text-white/60">Step-to-step completion pipeline</p>
            </div>
            <IconBadge icon={Sparkles} variant="sky" size="sm" />
          </div>

          <div className="my-4 space-y-3">
            {funnelSteps.map((step, idx) => (
              <div key={step.code} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="flex items-center gap-2 font-medium text-white/85">
                    <span className="font-mono-tech text-[10px] font-bold text-white/40">
                      {step.code}
                    </span>
                    <span>{step.label}</span>
                  </span>
                  <div className="flex items-center gap-2 font-mono-tech">
                    <strong className="text-white">{step.value}</strong>
                    <span className="w-10 text-right text-[10px] font-bold text-white/55">
                      {step.rateLabel}
                    </span>
                  </div>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${Math.max(step.value > 0 ? 6 : 0, step.pct)}%` }}
                    transition={{
                      duration: reducedMotion ? 0.05 : 0.55,
                      delay: reducedMotion ? 0 : idx * 0.06,
                    }}
                    className="h-full rounded-full"
                    style={{
                      backgroundColor: step.color,
                      boxShadow: `0 0 12px ${step.color}66`,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between border-t border-white/10 pt-3 font-mono-tech text-[10px] text-white/55">
            <span>{invites.filter((i) => i.status === "unused").length} unused invites</span>
            <button
              type="button"
              onClick={() => {
                playUiTap();
                onNavigateTab("invites");
              }}
              className="inline-flex cursor-pointer items-center gap-1 font-bold text-[#fbcfe8] hover:underline"
            >
              <span>Manage Invites</span>
              <ArrowUpRight className="h-3 w-3" />
            </button>
          </div>
        </SculptedCard>
      </div>

      {/* =====================================================================
          BOTTOM FUTURISTIC ANALYTICS DECK (3 Sliding Tabs + AnimatePresence)
         ===================================================================== */}
      <SculptedCard padding="md">
        <div className="mb-4 flex flex-col gap-3 @2xl:flex-row @2xl:items-center @2xl:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-[#fbcfe8]" />
              <span className="font-mono-tech text-[10px] font-bold tracking-[0.16em] text-[#fbcfe8] uppercase">
                TELEMETRY ANALYTICS ENGINE
              </span>
            </div>
            <h2 className="mt-1 font-display-condensed text-xl font-bold tracking-tight text-white sm:text-2xl">
              Fairness Odds, 3D Performance &amp; Live Activity
            </h2>
          </div>

          <SegmentedTabs
            items={deckTabs}
            activeId={activeDeckTab}
            onChange={setActiveDeckTab}
            ariaLabel="Overview analytics views"
            className="w-full @2xl:w-auto"
          />
        </div>

        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={activeDeckTab}
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
            animate={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
            transition={{ duration: reducedMotion ? 0.05 : 0.16 }}
          >
            {/* TAB 1: PRIZE DISTRIBUTION & TARGET VS ACTUAL FAIRNESS */}
            {activeDeckTab === "distribution" &&
              (prizeDistribution.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/15 bg-black/25 px-6 py-10 text-center">
                  <IconBadge icon={Disc} variant="gold" size="lg" className="mb-3" />
                  <p className="text-sm font-bold text-white">No wheel wedges configured yet</p>
                  <p className="mt-1 max-w-sm text-xs text-white/60">
                    Add prize segments in Wheel &amp; Prizes to track target odds vs. real win
                    distribution.
                  </p>
                  <Button
                    variant="cmsPrimary"
                    size="sm"
                    className="mt-4"
                    onClick={() => onNavigateTab("event-prizes")}
                  >
                    <span>Configure Wedges</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 @xl:grid-cols-2 @4xl:grid-cols-3">
                  {prizeDistribution.map((prize) => {
                    const rawWeight = weightByPrizeId.get(prize.prizeId) ?? 0;
                    const targetPct =
                      activeWeightSum > 0
                        ? Math.round((rawWeight / activeWeightSum) * 1000) / 10
                        : 0;
                    const actualPct =
                      totalWins > 0 ? Math.round((prize.winCount / totalWins) * 1000) / 10 : 0;

                    return (
                      <div
                        key={prize.prizeId}
                        className="rounded-2xl border border-white/12 bg-black/35 p-3.5 transition-colors hover:border-white/25"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="flex min-w-0 items-center gap-2 font-bold text-white">
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{
                                backgroundColor: prize.color,
                                boxShadow: `0 0 8px ${prize.color}`,
                              }}
                            />
                            <span className="truncate">{prize.label}</span>
                          </span>
                          <span className="shrink-0 font-mono-tech font-bold text-[#fbcfe8]">
                            {prize.rewardType === "cash"
                              ? formatPesos(prize.amountPhp)
                              : prize.rewardType === "item"
                                ? "Gift Item"
                                : prize.rewardType === "try_again"
                                  ? "Re-Spin"
                                  : "No Payout"}
                          </span>
                        </div>

                        {/* Target vs Actual Odds Comparison Bars */}
                        <div className="mt-3 space-y-1.5">
                          <div className="flex items-center justify-between font-mono-tech text-[10px]">
                            <span className="text-white/55">Target Odds</span>
                            <span className="font-bold text-white/85">{targetPct}%</span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                            <div
                              className="h-full rounded-full opacity-55"
                              style={{
                                width: `${Math.min(100, targetPct)}%`,
                                backgroundColor: prize.color,
                              }}
                            />
                          </div>

                          <div className="flex items-center justify-between font-mono-tech text-[10px] pt-0.5">
                            <span className="text-white/55">Actual Wins ({prize.winCount})</span>
                            <span className="font-bold text-[#fbcfe8]">{actualPct}%</span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                            <motion.div
                              initial={{ width: 0 }}
                              animate={{ width: `${Math.min(100, actualPct)}%` }}
                              transition={{ duration: reducedMotion ? 0.05 : 0.5 }}
                              className="h-full rounded-full"
                              style={{ backgroundColor: prize.color }}
                            />
                          </div>
                        </div>

                        <div className="mt-2.5 flex items-center justify-between border-t border-white/8 pt-2 font-mono-tech text-[10px] text-white/55">
                          <span>{prize.winCount} won</span>
                          <span>
                            {prize.stockRemaining === null
                              ? "∞ unlimited"
                              : `${prize.stockRemaining} left`}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ))}

            {/* TAB 2: 3D DEVICE QUALITY TIERS & AVG LOAD TIME */}
            {activeDeckTab === "performance" && (
              <div className="grid grid-cols-1 gap-3 @xl:grid-cols-2 @4xl:grid-cols-4">
                {deviceTierMetrics.map((metric) => {
                  const Icon =
                    metric.tier === "high"
                      ? Monitor
                      : metric.tier === "medium"
                        ? Smartphone
                        : metric.tier === "low"
                          ? Tablet
                          : Gauge;
                  const title =
                    metric.tier === "high"
                      ? "High Tier (Full 3D)"
                      : metric.tier === "medium"
                        ? "Medium Tier (Balanced)"
                        : metric.tier === "low"
                          ? "Low Tier (Lite 3D)"
                          : "Reduced Motion";
                  const sharePct =
                    totalDeviceSessions > 0
                      ? Math.round((metric.sessions / totalDeviceSessions) * 100)
                      : 0;
                  const loadHealthy = metric.avgLoadMs > 0 && metric.avgLoadMs <= 2500;

                  return (
                    <div
                      key={metric.tier}
                      className="rounded-2xl border border-white/12 bg-black/35 p-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <IconBadge icon={Icon} variant="sky" size="sm" />
                        <StatusBadge
                          variant={
                            metric.avgLoadMs === 0 ? "neutral" : loadHealthy ? "success" : "warning"
                          }
                        >
                          {metric.avgLoadMs === 0 ? "NO DATA" : loadHealthy ? "≤ 2.5s OK" : "SLOW"}
                        </StatusBadge>
                      </div>

                      <p className="mt-3 text-xs font-bold text-white">{title}</p>
                      <div className="mt-1.5 flex items-baseline justify-between gap-2">
                        <span className="font-display-condensed text-3xl font-bold text-white">
                          {metric.sessions}
                        </span>
                        <span className="font-mono-tech text-[11px] font-bold text-[#fbcfe8]">
                          {metric.avgLoadMs > 0 ? `${metric.avgLoadMs} ms avg` : "— ms"}
                        </span>
                      </div>

                      <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${sharePct}%` }}
                          transition={{ duration: reducedMotion ? 0.05 : 0.5 }}
                          className="h-full rounded-full bg-sky-400"
                        />
                      </div>
                      <p className="mt-1.5 font-mono-tech text-[10px] text-white/50">
                        {sharePct}% of tracked guest sessions
                      </p>
                    </div>
                  );
                })}
              </div>
            )}

            {/* TAB 3: LIVE ACTIVITY & AUDIT STREAM */}
            {activeDeckTab === "activity" &&
              (liveFeedItems.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/15 bg-black/25 px-6 py-10 text-center">
                  <IconBadge icon={Activity} variant="emerald" size="lg" className="mb-3" />
                  <p className="text-sm font-bold text-white">No activity recorded yet</p>
                  <p className="mt-1 max-w-xs text-xs text-white/60">
                    Completed spins and admin updates will stream here in real time.
                  </p>
                </div>
              ) : (
                <ScrollArea maxHeightClass="max-h-72" className="space-y-2 pr-1">
                  {liveFeedItems.map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-col gap-1.5 rounded-2xl border border-white/12 bg-black/35 px-3.5 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between sm:gap-3"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-black/40"
                          style={{ color: item.accentColor }}
                        >
                          {item.kind === "spin" ? (
                            <Trophy className="h-3.5 w-3.5" />
                          ) : (
                            <Activity className="h-3.5 w-3.5" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-md bg-white/10 px-1.5 py-0.5 font-mono-tech text-[9px] font-bold text-[#fbcfe8] uppercase">
                              {item.badge}
                            </span>
                            <span className="truncate font-semibold text-white">{item.title}</span>
                          </div>
                          <p className="truncate text-[10px] text-white/55">{item.subtitle}</p>
                        </div>
                      </div>
                      <span className="shrink-0 font-mono-tech text-[10px] text-white/50">
                        {new Date(item.atIso).toLocaleString("en-PH", {
                          month: "short",
                          day: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                          timeZone: "Asia/Manila",
                        })}
                      </span>
                    </div>
                  ))}
                </ScrollArea>
              ))}
          </motion.div>
        </AnimatePresence>
      </SculptedCard>
    </div>
  );
}
