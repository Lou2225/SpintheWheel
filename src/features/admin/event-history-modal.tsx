"use client";

import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { ScrollArea } from "@/components/ui/scroll-area";
import { StatusBadge } from "@/components/ui/status-badge";
import type { EventHistoryItem } from "@/features/spin/server-store";
import { formatPesos } from "@/lib/format";
import { Calendar, Check, Disc, KeyRound, Plus, Trophy } from "lucide-react";

interface EventHistoryModalProps {
  open: boolean;
  onClose: () => void;
  events: readonly EventHistoryItem[];
  activeEventId: string;
  onSelectEvent: (eventId: string) => void;
  onCreateNew: () => void;
}

/**
 * Displays all created Prize Wheel events with per-event budget caps,
 * awarded spend, spin counts, invite counts, and 1-click event switching.
 */
export function EventHistoryModal({
  open,
  onClose,
  events,
  activeEventId,
  onSelectEvent,
  onCreateNew,
}: EventHistoryModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Event History"
      subtitle="Switch between active or past events. Each event keeps its own prize pool, invites, payouts, and budget cap."
      size="lg"
      footer={
        <>
          <Button variant="cmsPill" size="sm" onClick={onClose}>
            Close
          </Button>
          <Button
            variant="cmsPrimary"
            size="sm"
            onClick={() => {
              onClose();
              onCreateNew();
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Create New Event</span>
          </Button>
        </>
      }
    >
      {events.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/15 bg-black/25 px-6 py-10 text-center">
          <p className="text-sm font-bold text-white">No events created yet</p>
          <p className="mt-1 max-w-xs text-xs text-white/60">
            Create your first prize wheel event to configure its budget cap, wedges, and invite
            links.
          </p>
        </div>
      ) : (
        <ScrollArea maxHeightClass="max-h-[400px]" className="space-y-2.5 pr-1">
          {events.map((item) => {
            const isActive = item.id === activeEventId;
            const pct =
              item.budgetCapPhp > 0
                ? Math.min(100, Math.round((item.totalAwardedPhp / item.budgetCapPhp) * 100))
                : 0;
            const statusVariant =
              item.status === "live"
                ? "success"
                : item.status === "ended"
                  ? "danger"
                  : item.status === "paused"
                    ? "warning"
                    : "info";

            return (
              <div
                key={item.id}
                className={`rounded-2xl border p-4 transition-colors ${
                  isActive
                    ? "border-[#fbcfe8]/55 bg-white/[0.09]"
                    : "border-white/15 bg-black/35 hover:border-white/28"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2.5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-bold text-white">{item.titleEn}</p>
                      <StatusBadge variant={statusVariant} dot>
                        {item.status}
                      </StatusBadge>
                    </div>
                    <p className="mt-0.5 flex items-center gap-1.5 font-mono-tech text-[11px] text-white/55">
                      <Calendar className="h-3 w-3" />
                      <span>
                        Created{" "}
                        {new Date(item.createdAtIso).toLocaleDateString("en-PH", {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                          timeZone: "Asia/Manila",
                        })}
                      </span>
                      {item.endsAtIso && (
                        <span>
                          · Ends{" "}
                          {new Date(item.endsAtIso).toLocaleDateString("en-PH", {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                            timeZone: "Asia/Manila",
                          })}
                        </span>
                      )}
                    </p>
                  </div>

                  {isActive ? (
                    <span className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#fbcfe8]/50 bg-[#fbcfe8]/15 px-3 font-mono-tech text-[11px] font-bold text-[#fbcfe8]">
                      <Check className="h-3.5 w-3.5" />
                      <span>Selected</span>
                    </span>
                  ) : (
                    <Button
                      variant="cmsPill"
                      size="sm"
                      onClick={() => {
                        onSelectEvent(item.id);
                        onClose();
                      }}
                    >
                      Switch Event
                    </Button>
                  )}
                </div>

                {/* Per-event Budget & Stats Strip */}
                <div className="mt-3 grid grid-cols-2 gap-2 border-t border-white/10 pt-2.5 sm:grid-cols-4">
                  <div className="rounded-xl bg-black/30 px-2.5 py-1.5">
                    <p className="font-mono-tech text-[10px] text-white/50">BUDGET</p>
                    <p className="font-mono-tech text-xs font-bold text-[#fbcfe8]">
                      {formatPesos(item.totalAwardedPhp)}
                      <span className="font-normal text-white/45">
                        {" "}
                        / {formatPesos(item.budgetCapPhp)}
                      </span>
                    </p>
                    {item.budgetCapPhp > 0 && (
                      <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-white/15">
                        <div
                          className="h-full rounded-full bg-[#fbcfe8]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 rounded-xl bg-black/30 px-2.5 py-1.5">
                    <Disc className="h-3.5 w-3.5 text-amber-300" />
                    <div>
                      <p className="font-mono-tech text-[10px] text-white/50">WEDGES</p>
                      <p className="font-mono-tech text-xs font-bold text-white">
                        {item.prizesCount}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 rounded-xl bg-black/30 px-2.5 py-1.5">
                    <KeyRound className="h-3.5 w-3.5 text-sky-300" />
                    <div>
                      <p className="font-mono-tech text-[10px] text-white/50">INVITES</p>
                      <p className="font-mono-tech text-xs font-bold text-white">
                        {item.invitesCount}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 rounded-xl bg-black/30 px-2.5 py-1.5">
                    <Trophy className="h-3.5 w-3.5 text-emerald-300" />
                    <div>
                      <p className="font-mono-tech text-[10px] text-white/50">SPINS</p>
                      <p className="font-mono-tech text-xs font-bold text-white">
                        {item.spinsCount}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </ScrollArea>
      )}
    </Modal>
  );
}
