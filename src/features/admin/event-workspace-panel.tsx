"use client";

import { Button } from "@/components/ui/button";
import { type DropdownOption, DropdownSelect } from "@/components/ui/dropdown";
import { StatusBadge } from "@/components/ui/status-badge";
import { type SegmentedTabItem, SegmentedTabs } from "@/components/ui/tabs";
import type { AdminDashboardSnapshot } from "@/features/admin/actions";
import { EventSettingsTab } from "@/features/admin/event-settings-tab";
import { EventWheelPrizesTab } from "@/features/admin/event-wheel-prizes-tab";
import { InvitesQrPanel } from "@/features/admin/invites-qr-panel";
import { ParticipantsPayoutPanel } from "@/features/admin/participants-payout-panel";
import { formatPesos } from "@/lib/format";
import { useReducedMotion } from "@/lib/perf/quality-tier";
import { ArrowLeft, CalendarRange, Plus } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useRef } from "react";

export type EventWorkspaceTab = "wheel" | "invites" | "payouts" | "settings";

const SUB_TAB_ORDER: Record<EventWorkspaceTab, number> = {
  wheel: 0,
  invites: 1,
  payouts: 2,
  settings: 3,
};

interface EventWorkspacePanelProps {
  snapshot: AdminDashboardSnapshot;
  activeSubTab: EventWorkspaceTab;
  globalSearch?: string;
  onChangeSubTab: (tab: EventWorkspaceTab) => void;
  onBackToDirectory: () => void;
  onSwitchEvent: (eventId: string) => void;
  onCreateNewEvent: () => void;
  onUpdated: () => Promise<void>;
}

/**
 * Module 02 (View B) — Dedicated Event Workspace (`Events / <Event Name>`):
 * Houses all event-scoped modules cleanly under one parent event:
 * 1. Wheel & Prizes (7-col editor + 5-col inline Live Wheel Preview)
 * 2. Invite Links (event-scoped links, modal generator, editable message, compact QR Pass)
 * 3. Payouts & Winners (full GCash, payout ref, edit, CSV export)
 * 4. Event Settings (lifecycle status, budget cap, end date, localized copy, privacy toggles)
 */
export function EventWorkspacePanel({
  snapshot,
  activeSubTab,
  globalSearch = "",
  onChangeSubTab,
  onBackToDirectory,
  onSwitchEvent,
  onCreateNewEvent,
  onUpdated,
}: EventWorkspacePanelProps) {
  const reducedMotion = useReducedMotion();
  const prevTabRef = useRef<EventWorkspaceTab>(activeSubTab);
  const slideDir = SUB_TAB_ORDER[activeSubTab] >= SUB_TAB_ORDER[prevTabRef.current] ? 1 : -1;
  prevTabRef.current = activeSubTab;

  const { event, events, prizes, invites, participants } = snapshot;
  const activeWedgesCount = prizes.filter((p) => p.isActive).length;
  const pendingPayoutsCount = participants.filter((p) => p.payoutStatus === "pending").length;

  const subTabs: readonly SegmentedTabItem<EventWorkspaceTab>[] = [
    { id: "wheel", label: "Wheel & Prizes", count: activeWedgesCount },
    { id: "invites", label: "Invite Links", count: invites.length },
    { id: "payouts", label: "Payouts", count: pendingPayoutsCount || participants.length },
    { id: "settings", label: "Event Settings" },
  ];

  const statusVariant =
    event.status === "live"
      ? "success"
      : event.status === "ended"
        ? "danger"
        : event.status === "paused"
          ? "warning"
          : "info";

  return (
    <div className="@container flex flex-col gap-3 xl:min-h-0 xl:flex-1 xl:gap-3.5">
      {/* Persistent Event Breadcrumb, Switcher & Inner Module Tabs (Container-Query Responsive) */}
      <div className="flex shrink-0 flex-col gap-2 rounded-2xl border border-white/15 bg-white/[0.06] px-2.5 py-2 backdrop-blur-xl sm:gap-2.5 sm:px-3.5 sm:py-2.5 @5xl:flex-row @5xl:items-center @5xl:justify-between">
        <div className="flex min-w-0 items-center justify-between gap-2 @5xl:justify-start">
          <div className="flex min-w-0 flex-1 items-center gap-2 @5xl:flex-initial">
            <Button variant="cmsPill" size="sm" onClick={onBackToDirectory} className="shrink-0">
              <ArrowLeft className="h-3.5 w-3.5 text-[#fbcfe8]" />
              <span className="hidden xs:inline sm:inline">All Events</span>
            </Button>

            {events.length > 1 ? (
              <div className="min-w-0 flex-1 sm:max-w-[240px]">
                <DropdownSelect
                  size="sm"
                  icon={CalendarRange}
                  ariaLabel="Switch active event"
                  value={event.id}
                  onChange={onSwitchEvent}
                  options={events.map(
                    (ev): DropdownOption<string> => ({
                      value: ev.id,
                      label: ev.titleEn || "Untitled Event",
                      description: `${ev.status.toUpperCase()} · Cap ${formatPesos(ev.budgetCapPhp)}`,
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
              <div className="flex min-w-0 flex-1 items-center gap-2 px-0.5 sm:px-1 @5xl:flex-initial">
                <span className="truncate text-sm font-bold text-white">
                  {event.content.title.en || "Untitled Event"}
                </span>
                <StatusBadge variant={statusVariant} dot className="shrink-0">
                  {event.status}
                </StatusBadge>
              </div>
            )}
          </div>

          <Button
            variant="cmsPill"
            size="sm"
            onClick={onCreateNewEvent}
            aria-label="Create new event"
            className="shrink-0"
          >
            <Plus className="h-3.5 w-3.5 text-[#fbcfe8]" />
            <span className="hidden sm:inline">New Event</span>
          </Button>
        </div>

        <SegmentedTabs
          items={subTabs}
          activeId={activeSubTab}
          onChange={onChangeSubTab}
          ariaLabel="Event workspace sections"
          className="w-full @5xl:w-auto"
        />
      </div>

      {/* Active Event Inner Module (Smooth Directional Sideways Transition) */}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={`${event.id || "blank"}-${activeSubTab}`}
          initial={reducedMotion ? { opacity: 0 } : { opacity: 0, x: slideDir * 16 }}
          animate={reducedMotion ? { opacity: 1 } : { opacity: 1, x: 0 }}
          exit={reducedMotion ? { opacity: 0 } : { opacity: 0, x: slideDir * -12 }}
          transition={{ duration: reducedMotion ? 0.05 : 0.17, ease: [0.22, 1, 0.36, 1] }}
          className={`w-full ${
            activeSubTab === "wheel" || activeSubTab === "invites"
              ? "xl:flex xl:min-h-0 xl:flex-1 xl:flex-col"
              : ""
          }`}
        >
          {activeSubTab === "wheel" && (
            <EventWheelPrizesTab
              key={`wheel-${event.id || "blank"}`}
              event={event}
              prizes={prizes}
              onUpdated={onUpdated}
            />
          )}

          {activeSubTab === "invites" && (
            <InvitesQrPanel
              key={`invites-${event.id || "blank"}`}
              invites={invites}
              eventId={event.id}
              eventTitle={event.content.title.en || "Spin the Wheel"}
              globalSearch={globalSearch}
              onUpdated={onUpdated}
            />
          )}

          {activeSubTab === "payouts" && (
            <ParticipantsPayoutPanel
              key={`payouts-${event.id || "blank"}`}
              participants={participants}
              eventTitle={event.content.title.en || "event"}
              globalSearch={globalSearch}
              onUpdated={onUpdated}
            />
          )}

          {activeSubTab === "settings" && (
            <EventSettingsTab
              key={`settings-${event.id || "blank"}`}
              event={event}
              onUpdated={onUpdated}
            />
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
