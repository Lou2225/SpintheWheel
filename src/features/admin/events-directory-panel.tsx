"use client";

import { Button } from "@/components/ui/button";
import { IconBadge } from "@/components/ui/icon-badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { SculptedCard } from "@/components/ui/sculpted-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { type SegmentedTabItem, SegmentedTabs } from "@/components/ui/tabs";
import type { DynamicEventConfig, EventHistoryItem } from "@/features/spin/server-store";
import { formatPesos } from "@/lib/format";
import { ArrowRight, Calendar, Disc, KeyRound, Plus, Sparkles, Trophy } from "lucide-react";
import { useState } from "react";

interface EventsDirectoryPanelProps {
  events: readonly EventHistoryItem[];
  activeEventId: string;
  globalSearch?: string;
  onOpenEvent: (eventId: string) => void;
  onCreateNew: () => void;
}

type EventFilter = "all" | DynamicEventConfig["status"];

/**
 * Module 02 (View A) — Events Directory & History:
 * Lists all active, draft, paused, and past events with per-event budget bars,
 * wedge/invite/spin stats, and 1-click entry into each Event Workspace.
 */
export function EventsDirectoryPanel({
  events,
  activeEventId,
  globalSearch = "",
  onOpenEvent,
  onCreateNew,
}: EventsDirectoryPanelProps) {
  const [filter, setFilter] = useState<EventFilter>("all");

  const filterTabs: readonly SegmentedTabItem<EventFilter>[] = [
    { id: "all", label: "All Events", count: events.length },
    { id: "live", label: "Live", count: events.filter((e) => e.status === "live").length },
    { id: "draft", label: "Draft", count: events.filter((e) => e.status === "draft").length },
    { id: "paused", label: "Paused", count: events.filter((e) => e.status === "paused").length },
    { id: "ended", label: "Ended", count: events.filter((e) => e.status === "ended").length },
  ];

  const filtered = events.filter((ev) => {
    if (filter !== "all" && ev.status !== filter) return false;
    if (globalSearch.trim()) {
      const q = globalSearch.toLowerCase();
      return ev.titleEn.toLowerCase().includes(q) || ev.slug.toLowerCase().includes(q);
    }
    return true;
  });

  return (
    <div className="@container flex flex-col gap-4 xl:min-h-0 xl:flex-1">
      <SculptedCard className="flex flex-col xl:min-h-0 xl:flex-1">
        <div className="mb-4 flex shrink-0 flex-col gap-2.5 @xl:flex-row @xl:items-center @xl:justify-between">
          <div className="min-w-0 max-w-full">
            <SegmentedTabs
              items={filterTabs}
              activeId={filter}
              onChange={setFilter}
              ariaLabel="Filter events by status"
            />
          </div>
          <Button
            variant="cmsPrimary"
            size="md"
            className="w-full shrink-0 @xl:w-auto"
            onClick={onCreateNew}
          >
            <Plus className="h-4 w-4 shrink-0" />
            <span>Create Event</span>
          </Button>
        </div>

        {filtered.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-white/15 bg-black/20 px-6 py-14 text-center">
            <IconBadge icon={Sparkles} variant="gold" size="lg" className="mb-3" />
            <p className="text-sm font-bold text-white">
              {events.length === 0
                ? "Create your first Prize Wheel event"
                : "No events match this filter"}
            </p>
            <p className="mt-1 max-w-sm text-xs leading-relaxed text-white/60">
              {events.length === 0
                ? "Each event manages its own 3D wheel prize pool, budget cap, one-time invite links, and winners payout history."
                : "Try selecting another status filter or clearing your search."}
            </p>
            {events.length === 0 && (
              <Button variant="cmsPrimary" size="sm" className="mt-4" onClick={onCreateNew}>
                <Plus className="h-3.5 w-3.5" />
                <span>Create First Event</span>
              </Button>
            )}
          </div>
        ) : (
          <ScrollArea maxHeightClass="max-h-[560px] xl:max-h-none" className="min-h-0 flex-1 pr-1">
            <div className="grid grid-cols-1 gap-4 @xl:grid-cols-2 @4xl:grid-cols-3">
              {filtered.map((ev) => {
                const isSelected = ev.id === activeEventId;
                const budgetPct =
                  ev.budgetCapPhp > 0
                    ? Math.min(100, Math.round((ev.totalAwardedPhp / ev.budgetCapPhp) * 100))
                    : 0;
                const statusVariant =
                  ev.status === "live"
                    ? "success"
                    : ev.status === "ended"
                      ? "danger"
                      : ev.status === "paused"
                        ? "warning"
                        : "info";

                return (
                  <article
                    key={ev.id}
                    className={`flex flex-col justify-between rounded-2xl border p-4 transition-all ${
                      isSelected
                        ? "border-[#fbcfe8]/50 bg-white/[0.08] shadow-[0_8px_28px_rgba(0,0,0,0.28)]"
                        : "border-white/15 bg-black/35 hover:border-white/30 hover:bg-white/[0.05]"
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="truncate text-base font-extrabold text-white">
                          {ev.titleEn || "Untitled Event"}
                        </h3>
                        <StatusBadge variant={statusVariant} dot>
                          {ev.status}
                        </StatusBadge>
                      </div>

                      <p className="mt-1 flex items-center gap-1.5 font-mono-tech text-[11px] text-white/55">
                        <Calendar className="h-3 w-3 shrink-0" />
                        <span>
                          {new Date(ev.createdAtIso).toLocaleDateString("en-PH", {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                            timeZone: "Asia/Manila",
                          })}
                        </span>
                        {ev.endsAtIso && (
                          <span>
                            →{" "}
                            {new Date(ev.endsAtIso).toLocaleDateString("en-PH", {
                              month: "short",
                              day: "numeric",
                              year: "numeric",
                              timeZone: "Asia/Manila",
                            })}
                          </span>
                        )}
                      </p>

                      {/* Per-event Budget Cap Progress */}
                      <div className="mt-3.5 rounded-xl border border-white/10 bg-black/35 p-2.5">
                        <div className="flex items-center justify-between font-mono-tech text-[11px]">
                          <span className="text-white/55">Budget Cap</span>
                          <span className="font-bold text-[#fbcfe8]">
                            {formatPesos(ev.totalAwardedPhp)}{" "}
                            <span className="font-normal text-white/45">
                              / {formatPesos(ev.budgetCapPhp)}
                            </span>
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/12">
                          <div
                            className="h-full rounded-full bg-[#fbcfe8] transition-all duration-300"
                            style={{ width: `${budgetPct}%` }}
                          />
                        </div>
                      </div>

                      {/* Event Stats Grid */}
                      <div className="mt-3 grid grid-cols-3 gap-2">
                        <div className="rounded-xl bg-black/30 px-2.5 py-2 text-center">
                          <Disc className="mx-auto h-3.5 w-3.5 text-amber-300" />
                          <p className="mt-1 font-mono-tech text-xs font-bold text-white">
                            {ev.prizesCount}
                          </p>
                          <p className="font-mono-tech text-[9px] text-white/50 uppercase">
                            Wedges
                          </p>
                        </div>

                        <div className="rounded-xl bg-black/30 px-2.5 py-2 text-center">
                          <KeyRound className="mx-auto h-3.5 w-3.5 text-sky-300" />
                          <p className="mt-1 font-mono-tech text-xs font-bold text-white">
                            {ev.invitesCount}
                          </p>
                          <p className="font-mono-tech text-[9px] text-white/50 uppercase">
                            Invites
                          </p>
                        </div>

                        <div className="rounded-xl bg-black/30 px-2.5 py-2 text-center">
                          <Trophy className="mx-auto h-3.5 w-3.5 text-emerald-300" />
                          <p className="mt-1 font-mono-tech text-xs font-bold text-white">
                            {ev.spinsCount}
                          </p>
                          <p className="font-mono-tech text-[9px] text-white/50 uppercase">Spins</p>
                        </div>
                      </div>
                    </div>

                    <Button
                      variant={isSelected ? "cmsPrimary" : "cmsPill"}
                      size="sm"
                      fullWidth
                      className="mt-4"
                      onClick={() => onOpenEvent(ev.id)}
                    >
                      <span>Open Workspace</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </article>
                );
              })}
            </div>
          </ScrollArea>
        )}
      </SculptedCard>
    </div>
  );
}
