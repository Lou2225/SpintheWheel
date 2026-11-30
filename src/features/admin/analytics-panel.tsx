"use client";

import { Button } from "@/components/ui/button";
import { IconBadge } from "@/components/ui/icon-badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { SculptedCard } from "@/components/ui/sculpted-card";
import { useToast } from "@/components/ui/toast";
import { InfoTooltip } from "@/components/ui/tooltip";
import type {
  AdminParticipantRecord,
  AnalyticsSummary,
  AuditLogEntry,
  InviteRecord,
} from "@/features/spin/server-store";
import { playUiTap } from "@/lib/audio/sound-effects";
import { formatPesos } from "@/lib/format";
import {
  ArrowUpRight,
  Calendar,
  Check,
  Database,
  Download,
  Eye,
  FileJson,
  FileText,
  Globe,
  Info,
  Layers,
  Mail,
  Monitor,
  RefreshCw,
  RotateCcw,
  Smartphone,
  Sparkles,
  Tablet,
  Trash2,
  Users,
} from "lucide-react";
import { motion } from "motion/react";
import { useState } from "react";

interface AnalyticsPanelProps {
  analytics: AnalyticsSummary;
  invites: readonly InviteRecord[];
  participants: readonly AdminParticipantRecord[];
  auditLogs: readonly AuditLogEntry[];
  onNavigateTab: (
    tab: "analytics" | "event-prizes" | "invites" | "participants" | "settings",
  ) => void;
}

type TelemetrySeriesTab = "funnel" | "distribution" | "audit";

/**
 * Editorial Bento Analytics & Overview Module modeled directly after the Portfolio CMS layout:
 * - Top Left (7 cols): Unified Split Hero KPI Bento Card (Left primary metric + 6-bar Period Activity Curve; Right 3 stacked cells with mini bar indicators)
 * - Top Right (5 cols): Filters & Reports Bento Card (Device & Invite Status checklists + CSV, JSON, BRIEF, CLEAR export buttons)
 * - Bottom Full-Width: Chronological Telemetry (`CONVERSION FUNNEL, PRIZE DISTRIBUTION & AUDIT TREND`) with 3 color-coded series tabs
 */
export function AnalyticsPanel({
  analytics,
  invites,
  participants,
  auditLogs,
  onNavigateTab,
}: AnalyticsPanelProps) {
  const { toast } = useToast();
  const { funnel, budget, prizeDistribution, payoutCounts, deviceTierMetrics } = analytics;

  const [selectedDevices, setSelectedDevices] = useState<Record<string, boolean>>({});
  const [selectedSources, setSelectedSources] = useState<Record<string, boolean>>({});
  const [activeSeries, setActiveSeries] = useState<TelemetrySeriesTab>("funnel");
  const [copiedBrief, setCopiedBrief] = useState(false);

  const budgetPct =
    budget.budgetCapPhp > 0
      ? Math.min(100, Math.round((budget.totalAwardedPhp / budget.budgetCapPhp) * 100))
      : 0;

  const conversionPct = ((funnel.spinsCompleted / Math.max(1, funnel.invitesOpened)) * 100).toFixed(
    1,
  );

  const maxPrizeWin = Math.max(1, ...prizeDistribution.map((p) => p.winCount));
  const maxFunnel = Math.max(1, funnel.invitesOpened, funnel.invitesCreated);

  const unusedInvitesCount = invites.filter((i) => i.status === "unused").length;
  const usedInvitesCount = invites.filter((i) => i.status === "used").length;
  const revokedInvitesCount = invites.filter((i) => i.status === "revoked").length;

  const handleExportCsv = () => {
    playUiTap();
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
      `"${p.displayName}"`,
      p.gcashNumberFull,
      `"${p.prizeTierName.en}"`,
      p.amountPhp,
      p.payoutStatus,
      `"${p.payoutRef}"`,
      p.spunAtIso,
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `spin-the-wheel-report-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast("Exported participants report CSV.");
  };

  const handleExportJson = () => {
    playUiTap();
    const payload = {
      exportedAt: new Date().toISOString(),
      analytics,
      participantsCount: participants.length,
      invitesCount: invites.length,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `spin-the-wheel-telemetry-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    toast("Exported telemetry snapshot JSON.");
  };

  const handleCopyBrief = async () => {
    playUiTap();
    const brief = [
      "SPIN THE WHEEL — EXECUTIVE TELEMETRY BRIEF",
      `Verified Spins: ${funnel.spinsCompleted} (${conversionPct}% conversion)`,
      `Budget Awarded: ${formatPesos(budget.totalAwardedPhp)} / ${formatPesos(budget.budgetCapPhp)} (${budgetPct}%)`,
      `Payouts Disbursed: ${formatPesos(budget.totalSentPhp)} (${payoutCounts.pending} pending)`,
      `Finite Stock Remaining: ${budget.remainingStockFinite} units`,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(brief);
      setCopiedBrief(true);
      window.setTimeout(() => setCopiedBrief(false), 1800);
      toast("Executive telemetry brief copied to clipboard.");
    } catch {
      toast({ message: "Unable to access clipboard.", variant: "error" });
    }
  };

  const handleResetFilters = () => {
    playUiTap();
    setSelectedDevices({});
    setSelectedSources({});
    toast({ message: "Telemetry filters cleared.", variant: "info" });
  };

  return (
    <div className="@container space-y-5 sm:space-y-6">
      {/* =====================================================================
          TOP ROW: Left 7-Col Split Hero Bento Card + Right 5-Col Filters & Reports Card
         ===================================================================== */}
      <div className="grid grid-cols-1 gap-4 @5xl:grid-cols-12 sm:gap-5">
        {/* LEFT 7 COLS: Unified Split Hero KPI Bento Card */}
        <SculptedCard padding="none" className="overflow-hidden @5xl:col-span-7">
          <div className="grid h-full grid-cols-1 divide-y divide-[var(--cms-border)] @2xl:grid-cols-12 @2xl:divide-x @2xl:divide-y-0">
            {/* LEFT HALF OF BENTO CARD: Primary Hero Metric + Activity Curve */}
            <div className="flex flex-col justify-between p-4 sm:p-6 @2xl:col-span-6">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5">
                    <h2 className="font-mono-tech text-xs font-bold tracking-widest text-[var(--cms-text)] uppercase">
                      VERIFIED SPINS
                    </h2>
                    <InfoTooltip content="Total completed one-time prize spins vs. total opened invite links." />
                  </div>
                  <p className="mt-0.5 text-xs text-[var(--cms-text-muted)]">Live Event Window</p>
                </div>

                <IconBadge icon={Eye} variant="gold" size="md" />
              </div>

              {/* Giant Display Number + Conversion Pill */}
              <div className="my-4">
                <div className="flex items-center gap-3">
                  <span className="font-display-condensed text-5xl font-bold tracking-tight text-[var(--cms-text)] sm:text-6xl">
                    {funnel.spinsCompleted}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[var(--cms-accent-soft)] px-2.5 py-1 font-mono-tech text-xs font-bold text-[var(--cms-accent)]">
                    <span>↗ {conversionPct}%</span>
                  </span>
                </div>

                <p className="mt-2 font-mono-tech text-[11px] text-[var(--cms-text-muted)]">
                  Conv <strong className="text-[var(--cms-text)]">{conversionPct}%</strong>
                  {"  ·  "}
                  Opened <strong className="text-[var(--cms-text)]">{funnel.invitesOpened}</strong>
                  {"  ·  "}
                  Entries{" "}
                  <strong className="text-[var(--cms-text)]">{funnel.entriesSubmitted}</strong>
                </p>
              </div>

              {/* Bottom Period Activity Curve (6 Vertical Segment Bars) */}
              <div>
                <div className="mb-2 flex items-center justify-between font-mono-tech text-[10px] font-semibold tracking-widest text-[var(--cms-text-subtle)] uppercase">
                  <span>PRIZE TIER ACTIVITY CURVE</span>
                  <span>{prizeDistribution.length} SEGMENTS</span>
                </div>

                <div className="grid h-12 grid-cols-6 items-end gap-1.5">
                  {prizeDistribution.slice(0, 6).map((prize, idx) => {
                    const heightPct = Math.max(
                      18,
                      Math.round((prize.winCount / maxPrizeWin) * 100),
                    );
                    const isPeak = idx === 0 || prize.winCount === maxPrizeWin;
                    return (
                      <div
                        key={prize.prizeId}
                        title={`${prize.label}: ${prize.winCount} won`}
                        className="flex h-full items-end"
                      >
                        <motion.div
                          initial={{ height: 0 }}
                          animate={{ height: `${heightPct}%` }}
                          transition={{ duration: 0.45, delay: idx * 0.04 }}
                          className={`w-full rounded-t-md ${
                            isPeak ? "bg-[var(--cms-accent)]" : "bg-[var(--cms-accent)]/35"
                          }`}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* RIGHT HALF OF BENTO CARD: 3 Stacked Horizontal Telemetry Cells */}
            <div className="flex flex-col divide-y divide-[var(--cms-border)] @2xl:col-span-6">
              {/* Stacked Cell 1: Budget Awarded */}
              <div className="flex flex-1 flex-col justify-between p-4 sm:px-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono-tech text-[11px] font-bold tracking-widest text-[var(--cms-text)] uppercase">
                      BUDGET AWARDED
                    </span>
                    <InfoTooltip content="Total peso value of prizes won so far compared against the Event Budget Cap." />
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigateTab("event-prizes")}
                    title="Configure event budget"
                    className="inline-flex cursor-pointer items-center gap-0.5 text-[var(--cms-accent)] hover:opacity-80"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="mt-1 flex items-end justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-display-condensed text-3xl text-[var(--cms-text)] sm:text-4xl">
                        {formatPesos(budget.totalAwardedPhp)}
                      </span>
                      <span className="rounded-full bg-[var(--cms-surface-subtle)] px-2 py-0.5 font-mono-tech text-[10px] font-bold text-[var(--cms-text-muted)]">
                        {budgetPct}.0%
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-[var(--cms-text-muted)]">
                      Cap {formatPesos(budget.budgetCapPhp)} · {funnel.spinsCompleted} awarded spins
                    </p>
                  </div>

                  {/* Mini Bar Indicator */}
                  <div className="flex h-8 items-end gap-1" aria-hidden="true">
                    <span className="h-7 w-1.5 rounded-t-xs bg-[var(--cms-accent)]" />
                    <span className="h-3 w-1.5 rounded-t-xs bg-[var(--cms-accent)]/35" />
                    <span className="h-2 w-1.5 rounded-t-xs bg-[var(--cms-accent)]/25" />
                    <span className="h-4 w-1.5 rounded-t-xs bg-[var(--cms-accent)]/45" />
                  </div>
                </div>
              </div>

              {/* Stacked Cell 2: Payouts & Fulfillment */}
              <div className="flex flex-1 flex-col justify-between p-4 sm:px-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono-tech text-[11px] font-bold tracking-widest text-[var(--cms-text)] uppercase">
                      PAYOUTS & TRANSFERS
                    </span>
                    <InfoTooltip content="GCash prize disbursements marked Sent vs. Pending fulfillment." />
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigateTab("participants")}
                    title="Manage GCash payouts"
                    className="inline-flex cursor-pointer items-center gap-0.5 text-[var(--cms-accent)] hover:opacity-80"
                  >
                    <Mail className="h-3.5 w-3.5" />
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="mt-1 flex items-end justify-between gap-2">
                  <div>
                    <div className="flex items-baseline gap-2">
                      <span className="font-display-condensed text-3xl text-[var(--cms-text)] sm:text-4xl">
                        {payoutCounts.sent}
                      </span>
                      <span className="font-mono-tech text-[10px] font-bold tracking-wider text-[var(--cms-accent)] uppercase">
                        {payoutCounts.pending} PENDING
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-[var(--cms-text-muted)]">
                      Disbursed: {formatPesos(budget.totalSentPhp)} · Queue:{" "}
                      {formatPesos(budget.totalPendingPhp)}
                    </p>
                  </div>

                  <div className="flex items-center gap-1" aria-hidden="true">
                    <span className="h-1 w-2 rounded-full bg-[var(--cms-border-strong)]" />
                    <span className="h-1 w-2 rounded-full bg-[var(--cms-border-strong)]" />
                    <span className="h-1 w-2 rounded-full bg-[var(--cms-border-strong)]" />
                    <span className="h-1 w-2 rounded-full bg-[var(--cms-border-strong)]" />
                  </div>
                </div>
              </div>

              {/* Stacked Cell 3: Published Wheel Inventory */}
              <div className="flex flex-1 flex-col justify-between p-4 sm:px-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono-tech text-[11px] font-bold tracking-widest text-[var(--cms-text)] uppercase">
                      PUBLISHED INVENTORY
                    </span>
                    <InfoTooltip content="Remaining finite prize stock across active 3D wheel segments." />
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigateTab("event-prizes")}
                    title="Edit 3D wheel inventory"
                    className="inline-flex cursor-pointer items-center gap-0.5 text-[var(--cms-accent)] hover:opacity-80"
                  >
                    <Layers className="h-3.5 w-3.5" />
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="mt-1 flex items-end justify-between gap-2">
                  <div>
                    <div className="flex items-baseline gap-1.5">
                      <span className="font-display-condensed text-3xl text-[var(--cms-text)] sm:text-4xl">
                        {budget.remainingStockFinite}
                      </span>
                      <span className="font-mono-tech text-xs font-bold text-[var(--cms-accent)]">
                        stock
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-[var(--cms-text-muted)]">
                      {prizeDistribution.length} Live Segments · + Unlimited Classic Tier
                    </p>
                  </div>

                  {/* 4 Vertical Accent Bars (Matches screenshot bottom-right) */}
                  <div className="flex h-6 items-end gap-1" aria-hidden="true">
                    <span className="h-5 w-1 rounded-xs bg-[var(--cms-accent)]" />
                    <span className="h-5 w-1 rounded-xs bg-[var(--cms-accent)]" />
                    <span className="h-5 w-1 rounded-xs bg-[var(--cms-accent)]" />
                    <span className="h-5 w-1 rounded-xs bg-[var(--cms-accent)]" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </SculptedCard>

        {/* RIGHT 5 COLS: FILTERS & REPORTS BENTO CARD */}
        <SculptedCard padding="md" className="flex flex-col justify-between @5xl:col-span-5">
          <div>
            {/* Card Header */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <IconBadge icon={Database} variant="gold" size="md" />
                <div>
                  <div className="flex items-center gap-1.5">
                    <h2 className="font-mono-tech text-xs font-bold tracking-widest text-[var(--cms-text)] uppercase">
                      FILTERS & REPORTS
                    </h2>
                    <InfoTooltip content="Filter telemetry by device quality tier or invite status and export CSV/JSON reports." />
                  </div>
                  <p className="font-mono-tech text-[11px] text-[var(--cms-text-muted)]">
                    {participants.length}/{invites.length} records · live telemetry
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/12 px-2.5 py-0.5 font-mono-tech text-[10px] font-bold text-emerald-300 uppercase">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                  <span>REALTIME</span>
                </span>
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex cursor-pointer items-center gap-1 font-mono-tech text-[11px] font-semibold text-[var(--cms-text-muted)] hover:text-[var(--cms-accent)]"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>RESET</span>
                </button>
              </div>
            </div>

            {/* Secondary Pill Bar (Date Window & Quick Scope Switch) */}
            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex h-9 items-center gap-2 rounded-full border border-[var(--cms-border)] bg-[var(--cms-surface-subtle)] px-3.5 text-xs font-semibold text-[var(--cms-text)]">
                <Calendar className="h-3.5 w-3.5 text-[var(--cms-accent)]" />
                <span>Live Event Window</span>
              </div>

              <Button variant="cmsPill" size="sm" onClick={() => onNavigateTab("participants")}>
                <Users className="h-3.5 w-3.5 text-[var(--cms-accent)]" />
                <span>Participants ⇄</span>
              </Button>
            </div>

            {/* Two Side-by-Side Inset Checklist Boxes (DEVICE + INVITE SOURCE) */}
            <div className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {/* Box 1: DEVICE TIER */}
              <div className="rounded-xl border border-[var(--cms-border)] bg-[var(--cms-surface-subtle)] p-3">
                <div className="mb-2 flex items-center justify-between font-mono-tech text-[10px] font-bold tracking-widest text-[var(--cms-text-muted)] uppercase">
                  <span>⊞ DEVICE TIER</span>
                  <span>All</span>
                </div>
                <div className="space-y-2 text-xs">
                  {deviceTierMetrics.slice(0, 3).map((d, i) => {
                    const DeviceIcon = i === 0 ? Monitor : i === 1 ? Smartphone : Tablet;
                    const label =
                      d.tier === "high"
                        ? "Desktop (High)"
                        : d.tier === "medium"
                          ? "Mobile (Med)"
                          : "Tablet (Low)";
                    return (
                      <label
                        key={d.tier}
                        className="flex cursor-pointer items-center justify-between gap-2 text-[var(--cms-text)]"
                      >
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={Boolean(selectedDevices[d.tier])}
                            onChange={(e) =>
                              setSelectedDevices((prev) => ({
                                ...prev,
                                [d.tier]: e.target.checked,
                              }))
                            }
                            className="h-3.5 w-3.5 rounded accent-[var(--cms-accent)]"
                          />
                          <DeviceIcon className="h-3.5 w-3.5 text-[var(--cms-text-muted)]" />
                          <span>{label}</span>
                        </span>
                        <span className="font-mono-tech text-[11px] font-semibold text-[var(--cms-text-muted)]">
                          {d.sessions}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Box 2: INVITE SOURCE & STATUS */}
              <div className="rounded-xl border border-[var(--cms-border)] bg-[var(--cms-surface-subtle)] p-3">
                <div className="mb-2 flex items-center justify-between font-mono-tech text-[10px] font-bold tracking-widest text-[var(--cms-text-muted)] uppercase">
                  <span className="flex items-center gap-1">
                    <Globe className="h-3 w-3 text-[var(--cms-accent)]" />
                    <span>INVITE STATUS</span>
                  </span>
                  <span>All</span>
                </div>
                <div className="space-y-2 text-xs">
                  {[
                    { id: "unused", label: "Active / Unused", count: unusedInvitesCount },
                    { id: "used", label: "Completed Spins", count: usedInvitesCount },
                    { id: "revoked", label: "Revoked / Expired", count: revokedInvitesCount },
                    { id: "pending", label: "Pending Payouts", count: payoutCounts.pending },
                  ].map((src) => (
                    <label
                      key={src.id}
                      className="flex cursor-pointer items-center justify-between gap-2 text-[var(--cms-text)]"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <input
                          type="checkbox"
                          checked={Boolean(selectedSources[src.id])}
                          onChange={(e) =>
                            setSelectedSources((prev) => ({
                              ...prev,
                              [src.id]: e.target.checked,
                            }))
                          }
                          className="h-3.5 w-3.5 shrink-0 rounded accent-[var(--cms-accent)]"
                        />
                        <span className="truncate">{src.label}</span>
                      </span>
                      <span className="font-mono-tech text-[11px] font-semibold text-[var(--cms-text-muted)]">
                        {src.count}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Bottom 4 Reusable Action Buttons: CSV, JSON, BRIEF, CLEAR */}
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Button variant="cmsPrimary" size="md" fullWidth onClick={handleExportCsv}>
              <Download className="h-3.5 w-3.5 shrink-0" />
              <span>CSV</span>
            </Button>

            <Button variant="cmsPill" size="md" fullWidth onClick={handleExportJson}>
              <FileJson className="h-3.5 w-3.5 shrink-0 text-[#fbcfe8]" />
              <span>JSON</span>
            </Button>

            <Button variant="cmsPill" size="md" fullWidth onClick={handleCopyBrief}>
              {copiedBrief ? (
                <>
                  <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  <span>COPIED</span>
                </>
              ) : (
                <>
                  <FileText className="h-3.5 w-3.5 shrink-0 text-[#fbcfe8]" />
                  <span>BRIEF</span>
                </>
              )}
            </Button>

            <Button variant="dangerPill" size="md" fullWidth onClick={handleResetFilters}>
              <Trash2 className="h-3.5 w-3.5 shrink-0" />
              <span>CLEAR</span>
            </Button>
          </div>
        </SculptedCard>
      </div>

      {/* =====================================================================
          BOTTOM FULL-WIDTH CARD: CHRONOLOGICAL TELEMETRY & TABBED SERIES
         ===================================================================== */}
      <SculptedCard padding="lg">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-[var(--cms-accent)]" />
              <span className="font-mono-tech text-[11px] font-bold tracking-[0.16em] text-[var(--cms-accent)] uppercase">
                CHRONOLOGICAL TELEMETRY · LIVE EVENT
              </span>
            </div>
            <h2 className="mt-1 font-display-condensed text-xl font-bold tracking-tight text-[var(--cms-text)] sm:text-2xl">
              Funnel, Prize Distribution & Conversions Trend
            </h2>
          </div>

          <IconBadge icon={Layers} variant="gold" size="md" />
        </div>

        {/* Series Tab Table Container */}
        <div className="overflow-hidden rounded-2xl border border-[var(--cms-border)] bg-[var(--cms-surface-subtle)]">
          {/* Top Sub-bar */}
          <div className="flex items-center justify-between border-b border-[var(--cms-border)] px-4 py-2.5">
            <div className="flex items-center gap-2 text-xs font-bold text-[var(--cms-text)]">
              <span className="h-2 w-2 rounded-full bg-[var(--cms-accent)]" />
              <span>Today (Live Event Stream)</span>
            </div>
            <span className="font-mono-tech text-[10px] font-bold tracking-widest text-[var(--cms-text-subtle)] uppercase">
              TAP SERIES
            </span>
          </div>

          {/* 3 Color-Coded Series Tabs (Matches screenshot bottom bar) */}
          <div className="grid grid-cols-1 divide-y divide-[var(--cms-border)] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            <button
              type="button"
              onClick={() => {
                playUiTap();
                setActiveSeries("funnel");
              }}
              className={`flex cursor-pointer items-center justify-between border-t-2 px-4 py-3 text-left transition-colors ${
                activeSeries === "funnel"
                  ? "border-t-[var(--cms-accent)] bg-[var(--cms-surface)]"
                  : "border-t-transparent hover:bg-[var(--cms-surface)]/50"
              }`}
            >
              <span className="flex items-center gap-2 font-mono-tech text-[11px] font-bold tracking-wider text-[var(--cms-text)] uppercase">
                <span className="h-2 w-2 rounded-full bg-[var(--cms-accent)]" />
                <span>CONVERSION FUNNEL</span>
              </span>
              <span className="font-mono-tech text-xs font-bold text-[var(--cms-accent)]">
                {conversionPct}%
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                playUiTap();
                setActiveSeries("distribution");
              }}
              className={`flex cursor-pointer items-center justify-between border-t-2 px-4 py-3 text-left transition-colors ${
                activeSeries === "distribution"
                  ? "border-t-sky-500 bg-[var(--cms-surface)]"
                  : "border-t-transparent hover:bg-[var(--cms-surface)]/50"
              }`}
            >
              <span className="flex items-center gap-2 font-mono-tech text-[11px] font-bold tracking-wider text-[var(--cms-text)] uppercase">
                <span className="h-2 w-2 rounded-full bg-sky-500" />
                <span>PRIZE TIER INVENTORY</span>
              </span>
              <span className="font-mono-tech text-xs font-bold text-sky-600 dark:text-sky-400">
                {prizeDistribution.length} tiers
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                playUiTap();
                setActiveSeries("audit");
              }}
              className={`flex cursor-pointer items-center justify-between border-t-2 px-4 py-3 text-left transition-colors ${
                activeSeries === "audit"
                  ? "border-t-emerald-500 bg-[var(--cms-surface)]"
                  : "border-t-transparent hover:bg-[var(--cms-surface)]/50"
              }`}
            >
              <span className="flex items-center gap-2 font-mono-tech text-[11px] font-bold tracking-wider text-[var(--cms-text)] uppercase">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                <span>AUDIT & PAYOUT LOG</span>
              </span>
              <span className="font-mono-tech text-xs font-bold text-emerald-600 dark:text-emerald-400">
                {auditLogs.length} events
              </span>
            </button>
          </div>

          {/* Series Content Body */}
          <div className="border-t border-[var(--cms-border)] bg-[var(--cms-surface)] p-5">
            {activeSeries === "funnel" && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  {
                    step: "01 // INVITES CREATED",
                    value: funnel.invitesCreated,
                    color: "#38BDF8",
                  },
                  {
                    step: "02 // INVITES OPENED",
                    value: funnel.invitesOpened,
                    color: "#6366F1",
                  },
                  {
                    step: "03 // REGISTERED",
                    value: funnel.entriesSubmitted,
                    color: "#F59E0B",
                  },
                  {
                    step: "04 // SPINS COMPLETED",
                    value: funnel.spinsCompleted,
                    color: "#10B981",
                  },
                ].map((item) => {
                  const pct = Math.max(10, Math.round((item.value / maxFunnel) * 100));
                  return (
                    <div
                      key={item.step}
                      className="rounded-xl border border-[var(--cms-border)] bg-[var(--cms-surface-subtle)] p-4"
                    >
                      <p className="font-mono-tech text-[10px] font-bold tracking-widest text-[var(--cms-text-muted)] uppercase">
                        {item.step}
                      </p>
                      <p className="mt-1 font-display-condensed text-4xl text-[var(--cms-text)]">
                        {item.value}
                      </p>
                      <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${pct}%` }}
                          transition={{ duration: 0.55 }}
                          className="h-full rounded-full"
                          style={{ backgroundColor: item.color }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {activeSeries === "distribution" && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {prizeDistribution.map((prize) => {
                  const barPct = Math.max(8, Math.round((prize.winCount / maxPrizeWin) * 100));
                  return (
                    <div
                      key={prize.prizeId}
                      className="rounded-xl border border-[var(--cms-border)] bg-[var(--cms-surface-subtle)] p-3.5"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="flex items-center gap-2 font-bold text-[var(--cms-text)]">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: prize.color }}
                          />
                          <span>{prize.label}</span>
                        </span>
                        <span className="font-mono-tech font-bold text-[var(--cms-accent)]">
                          {prize.rewardType === "cash"
                            ? formatPesos(prize.amountPhp)
                            : prize.rewardType === "item"
                              ? "Gift Item"
                              : prize.rewardType === "try_again"
                                ? "Free Re-Spin"
                                : "No Payout"}
                        </span>
                      </div>
                      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${barPct}%`, backgroundColor: prize.color }}
                        />
                      </div>
                      <div className="mt-1.5 flex justify-between font-mono-tech text-[11px] text-[var(--cms-text-muted)]">
                        <span>{prize.winCount} won</span>
                        <span>
                          {prize.stockRemaining === null
                            ? "∞ stock left"
                            : `${prize.stockRemaining} left`}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {activeSeries === "audit" && (
              <ScrollArea maxHeightClass="max-h-56" className="space-y-2">
                {auditLogs.map((log) => (
                  <div
                    key={log.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--cms-border)] bg-[var(--cms-surface-subtle)] px-3.5 py-2.5 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="rounded-md bg-[var(--cms-accent-soft)] px-2 py-0.5 font-mono-tech text-[10px] font-bold text-[var(--cms-accent)] uppercase">
                        {log.action}
                      </span>
                      <span className="truncate font-medium text-[var(--cms-text)]">
                        {log.summary}
                      </span>
                    </div>
                    <span className="font-mono-tech text-[11px] text-[var(--cms-text-muted)]">
                      {new Date(log.atIso).toLocaleTimeString("en-PH", {
                        hour: "2-digit",
                        minute: "2-digit",
                        second: "2-digit",
                      })}
                    </span>
                  </div>
                ))}
              </ScrollArea>
            )}
          </div>
        </div>
      </SculptedCard>
    </div>
  );
}
