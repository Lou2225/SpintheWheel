"use client";

import { Button } from "@/components/ui/button";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { FormField } from "@/components/ui/form-field";
import { IconBadge, type IconBadgeProps } from "@/components/ui/icon-badge";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { SculptedCard, SculptedCardHeader } from "@/components/ui/sculpted-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { type SegmentedTabItem, SegmentedTabs } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { updateAdminPasscodeAction } from "@/features/admin/actions";
import type {
  AdminParticipantRecord,
  AuditLogEntry,
  DynamicEventConfig,
  EventHistoryItem,
  InviteRecord,
} from "@/features/spin/server-store";
import { playUiTap } from "@/lib/audio/sound-effects";
import { useReducedMotion } from "@/lib/perf/quality-tier";
import type { AdminAuthMode } from "@/lib/security/admin-session";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Database,
  Download,
  KeyRound,
  Lock,
  type LucideIcon,
  Palette,
  Search,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { type FormEvent, useCallback, useState } from "react";

export type SettingsSubPage = "account" | "appearance" | "audit";

type AuditFilter = "all" | "events" | "prizes" | "invites" | "payouts";

interface SettingsSecurityPanelProps {
  event: DynamicEventConfig;
  events: readonly EventHistoryItem[];
  invites: readonly InviteRecord[];
  participants: readonly AdminParticipantRecord[];
  auditLogs: readonly AuditLogEntry[];
  authMode: AdminAuthMode;
  adminEmail: string | null;
  lastSignInAt: string | null;
  isBlueTheme: boolean;
  activePage: SettingsSubPage | null;
  onChangePage: (page: SettingsSubPage | null) => void;
  onSelectTheme: (blue: boolean) => void;
  onLockSession: (scope?: "local" | "global") => void;
  onUpdated: () => Promise<void>;
}

interface SettingsHubCardConfig {
  id: SettingsSubPage;
  category: string;
  title: string;
  description: string;
  icon: LucideIcon;
  iconVariant: IconBadgeProps["variant"];
  badgeText: string;
  badgeVariant: "success" | "gold" | "info" | "neutral";
}

function classifyAuditAction(action: string): Exclude<AuditFilter, "all"> | "other" {
  const lower = action.toLowerCase();
  if (lower.includes("event")) return "events";
  if (lower.includes("prize")) return "prizes";
  if (lower.includes("invite")) return "invites";
  if (lower.includes("payout") || lower.includes("participant") || lower.includes("spin")) {
    return "payouts";
  }
  return "other";
}

/**
 * Module 03 — System Settings (`/admin`):
 * Clean 3-card Settings Hub that navigates to dedicated full-width sub-pages
 * (`Account & Session`, `Appearance`, `Audit Log & Vault Export`) with smooth
 * directional Motion transitions.
 */
export function SettingsSecurityPanel({
  event,
  events,
  invites,
  participants,
  auditLogs,
  authMode,
  adminEmail,
  lastSignInAt,
  isBlueTheme,
  activePage,
  onChangePage,
  onSelectTheme,
  onLockSession,
  onUpdated,
}: SettingsSecurityPanelProps) {
  const reducedMotion = useReducedMotion();
  const { toast } = useToast();

  const [currentPasscode, setCurrentPasscode] = useState("");
  const [newPasscode, setNewPasscode] = useState("");
  const [passcodeError, setPasscodeError] = useState<string | null>(null);
  const [isUpdatingPasscode, setIsUpdatingPasscode] = useState(false);
  const [isPasscodeConfirmOpen, setIsPasscodeConfirmOpen] = useState(false);

  const [auditFilter, setAuditFilter] = useState<AuditFilter>("all");
  const [auditSearch, setAuditSearch] = useState("");

  const hubCards: readonly SettingsHubCardConfig[] = [
    {
      id: "account",
      category: "ORGANIZER ACCESS",
      title: "Account & Session",
      description:
        authMode === "supabase"
          ? "Allowlisted Supabase organizer identity, active session controls & sign-out"
          : "Local organizer passcode rotation, session status & quick lock",
      icon: authMode === "supabase" ? UserCheck : KeyRound,
      iconVariant: "gold",
      badgeText: authMode === "supabase" ? "SUPABASE AUTH" : "LOCAL DEV",
      badgeVariant: "success",
    },
    {
      id: "appearance",
      category: "STUDIO THEME",
      title: "Appearance",
      description: "Switch Admin Studio radial backdrop presets across all workspace modules",
      icon: Palette,
      iconVariant: "sky",
      badgeText: isBlueTheme ? "SAPPHIRE BLUE" : "EMERALD TEAL",
      badgeVariant: "gold",
    },
    {
      id: "audit",
      category: "COMPLIANCE & BACKUP",
      title: "Audit Log & Vault Export",
      description: "Inspect immutable admin mutation history and download full JSON studio backups",
      icon: Database,
      iconVariant: "emerald",
      badgeText: `${auditLogs.length} LOGS`,
      badgeVariant: "info",
    },
  ];

  const handlePasscodeRotate = (e: FormEvent) => {
    e.preventDefault();
    playUiTap();
    setPasscodeError(null);

    if (!currentPasscode.trim() || !newPasscode.trim()) {
      setPasscodeError("Please enter both your current passcode and a new passcode.");
      return;
    }
    const cleanNew = newPasscode.trim();
    if (cleanNew.length < 4 || cleanNew.length > 32) {
      setPasscodeError("New passcode must be between 4 and 32 characters.");
      return;
    }
    setIsPasscodeConfirmOpen(true);
  };

  const executePasscodeRotate = useCallback(async () => {
    setIsUpdatingPasscode(true);
    const res = await updateAdminPasscodeAction({
      currentPasscode,
      newPasscode,
    });
    setIsUpdatingPasscode(false);
    setIsPasscodeConfirmOpen(false);

    if (!res.ok) {
      setPasscodeError(res.error);
      return;
    }

    setCurrentPasscode("");
    setNewPasscode("");
    toast("Admin passcode rotated and recorded in the security audit trail.");
    await onUpdated();
  }, [currentPasscode, newPasscode, onUpdated, toast]);

  const handleDownloadSnapshot = () => {
    playUiTap();
    const payload = {
      exportedAt: new Date().toISOString(),
      eventsSummary: events,
      activeEvent: event,
      invitesCount: invites.length,
      participantsCount: participants.length,
      auditLogs,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `spin-the-wheel-vault-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    toast("Exported studio vault JSON snapshot.");
  };

  const auditTabs: readonly SegmentedTabItem<AuditFilter>[] = [
    { id: "all", label: "All", count: auditLogs.length },
    {
      id: "events",
      label: "Events",
      count: auditLogs.filter((l) => classifyAuditAction(l.action) === "events").length,
    },
    {
      id: "prizes",
      label: "Prizes",
      count: auditLogs.filter((l) => classifyAuditAction(l.action) === "prizes").length,
    },
    {
      id: "invites",
      label: "Invites",
      count: auditLogs.filter((l) => classifyAuditAction(l.action) === "invites").length,
    },
    {
      id: "payouts",
      label: "Payouts",
      count: auditLogs.filter((l) => classifyAuditAction(l.action) === "payouts").length,
    },
  ];

  const filteredAuditLogs = auditLogs.filter((log) => {
    if (auditFilter !== "all" && classifyAuditAction(log.action) !== auditFilter) {
      return false;
    }
    if (auditSearch.trim()) {
      const q = auditSearch.toLowerCase();
      return log.summary.toLowerCase().includes(q) || log.action.toLowerCase().includes(q);
    }
    return true;
  });

  const activeCardMeta = hubCards.find((c) => c.id === activePage) ?? null;

  return (
    <div className="@container w-full">
      <AnimatePresence mode="wait" initial={false}>
        {activePage === null ? (
          <motion.div
            key="settings-hub"
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, x: -16 }}
            animate={reducedMotion ? { opacity: 1 } : { opacity: 1, x: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, x: -12 }}
            transition={{ duration: reducedMotion ? 0.05 : 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="grid grid-cols-1 gap-4 @2xl:grid-cols-2 @4xl:grid-cols-3"
          >
            {hubCards.map((card) => (
              <button
                key={card.id}
                type="button"
                onClick={() => {
                  playUiTap();
                  onChangePage(card.id);
                }}
                className="group flex h-full cursor-pointer flex-col justify-between rounded-[24px] border border-white/[0.14] bg-[rgba(8,20,32,0.78)] p-5 text-left text-white shadow-[0_10px_32px_rgba(0,0,0,0.22)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#fbcfe8]/50 hover:bg-[rgba(12,28,44,0.86)] focus-visible:ring-2 focus-visible:ring-[#fbcfe8] focus-visible:outline-none"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <IconBadge icon={card.icon} variant={card.iconVariant} size="lg" />
                    <StatusBadge variant={card.badgeVariant}>{card.badgeText}</StatusBadge>
                  </div>

                  <p className="mt-4 font-mono-tech text-[10px] font-bold tracking-[0.16em] text-[#fbcfe8]/85 uppercase">
                    {card.category}
                  </p>
                  <h2 className="font-nav-manrope mt-1 text-base font-extrabold text-white transition-colors group-hover:text-[#fbcfe8]">
                    {card.title}
                  </h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-white/65">{card.description}</p>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-3.5 text-xs font-bold text-[#fbcfe8]">
                  <span>Open {card.title}</span>
                  <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
                </div>
              </button>
            ))}
          </motion.div>
        ) : (
          <motion.div
            key={`settings-page-${activePage}`}
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, x: 18 }}
            animate={reducedMotion ? { opacity: 1 } : { opacity: 1, x: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, x: 14 }}
            transition={{ duration: reducedMotion ? 0.05 : 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-4"
          >
            {/* Dedicated Sub-Page Breadcrumb Header Bar */}
            <nav
              aria-label="Settings breadcrumb"
              className="flex items-center justify-between gap-2 rounded-2xl border border-white/15 bg-white/[0.06] px-2.5 py-2 backdrop-blur-xl sm:px-4 sm:py-2.5"
            >
              <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2.5">
                <Button
                  variant="cmsPill"
                  size="sm"
                  onClick={() => onChangePage(null)}
                  className="h-8 shrink-0 px-2.5 sm:h-9 sm:px-3.5"
                  aria-label="Back to System Settings"
                >
                  <ArrowLeft className="h-3.5 w-3.5 shrink-0 text-[#fbcfe8]" />
                  <span className="hidden sm:inline">System Settings</span>
                  <span className="sm:hidden">Settings</span>
                </Button>

                {activeCardMeta && (
                  <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
                    <span className="shrink-0 text-white/30" aria-hidden="true">
                      /
                    </span>
                    <span className="truncate text-xs font-bold text-white sm:text-sm">
                      {activeCardMeta.title}
                    </span>
                  </div>
                )}
              </div>

              {activeCardMeta && (
                <StatusBadge
                  variant={activeCardMeta.badgeVariant}
                  size="sm"
                  dot
                  className="shrink-0"
                >
                  {activeCardMeta.badgeText}
                </StatusBadge>
              )}
            </nav>

            {/* SUB-PAGE 1: ACCOUNT & SESSION */}
            {activePage === "account" && (
              <div className="space-y-4">
                <SculptedCard>
                  <SculptedCardHeader
                    icon={UserCheck}
                    iconVariant="gold"
                    title="Active Organizer Session"
                    subtitle="Authenticated admin identity & allowlist verification"
                  />

                  <div className="grid grid-cols-1 gap-3 @xl:grid-cols-2">
                    <div className="rounded-2xl border border-white/12 bg-black/35 p-4">
                      <p className="font-mono-tech text-[10px] font-bold tracking-widest text-white/55 uppercase">
                        SIGNED IN AS
                      </p>
                      <p className="mt-1 truncate text-sm font-extrabold text-white">
                        {adminEmail ?? "Local Organizer"}
                      </p>
                      <div className="mt-2.5 flex flex-wrap items-center gap-2">
                        <StatusBadge variant="success" dot>
                          {authMode === "supabase"
                            ? "Allowlisted Admin (RLS Verified)"
                            : "Local Signed Cookie Session"}
                        </StatusBadge>
                        {lastSignInAt && (
                          <span className="font-mono-tech text-[10px] text-white/55">
                            Last sign-in:{" "}
                            {new Date(lastSignInAt).toLocaleString("en-PH", {
                              month: "short",
                              day: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                              timeZone: "Asia/Manila",
                            })}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="rounded-2xl border border-white/12 bg-black/35 p-4">
                      <p className="font-mono-tech text-[10px] font-bold tracking-widest text-white/55 uppercase">
                        PRIVACY & SECURITY POSTURE
                      </p>
                      <p className="mt-1 flex items-center gap-1.5 text-xs font-bold text-emerald-300">
                        <ShieldCheck className="h-4 w-4 shrink-0" />
                        <span>RA 10173 Masking · Server-Authoritative Spins</span>
                      </p>
                      <p className="mt-1 text-[11px] leading-relaxed text-white/60">
                        Full GCash numbers are isolated behind admin-only RLS policies and never
                        exposed to guests or logs.
                      </p>
                    </div>
                  </div>

                  <div
                    className={`mt-5 grid w-full gap-2.5 border-t border-white/10 pt-4 ${
                      authMode === "supabase" ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1"
                    }`}
                  >
                    {authMode === "supabase" && (
                      <Button
                        variant="cmsPill"
                        size="md"
                        fullWidth
                        onClick={() => onLockSession("global")}
                      >
                        <ShieldCheck className="h-4 w-4 shrink-0 text-amber-300" />
                        <span>Sign Out All Devices</span>
                      </Button>
                    )}
                    <Button
                      variant="dangerPill"
                      size="md"
                      fullWidth
                      onClick={() => onLockSession("local")}
                    >
                      <Lock className="h-4 w-4 shrink-0" />
                      <span>
                        {authMode === "supabase" ? "Sign Out & Lock Studio" : "Lock Session Now"}
                      </span>
                    </Button>
                  </div>
                </SculptedCard>

                {/* Local Dev Mode Only: Passcode Rotation */}
                {authMode === "local-passcode" && (
                  <SculptedCard>
                    <SculptedCardHeader
                      icon={KeyRound}
                      iconVariant="gold"
                      title="Local Dev Passcode Rotation"
                      subtitle="Only shown when Supabase Auth is not active"
                    />

                    <form onSubmit={handlePasscodeRotate} noValidate className="space-y-4">
                      <div className="grid grid-cols-1 gap-3.5 @xl:grid-cols-2">
                        <FormField
                          htmlFor="set-curr-pass"
                          label="Current Organizer Passcode"
                          error={passcodeError}
                          errorId="rotate-passcode-error"
                        >
                          <Input
                            id="set-curr-pass"
                            type="password"
                            value={currentPasscode}
                            hasError={Boolean(passcodeError)}
                            onChange={(e) => {
                              setCurrentPasscode(e.target.value);
                              if (passcodeError) setPasscodeError(null);
                            }}
                            placeholder="Enter current passcode"
                            className="font-mono-tech"
                          />
                        </FormField>

                        <FormField
                          htmlFor="set-new-pass"
                          label="New Organizer Passcode (4–32 chars)"
                        >
                          <Input
                            id="set-new-pass"
                            type="password"
                            maxLength={32}
                            value={newPasscode}
                            onChange={(e) => {
                              setNewPasscode(e.target.value);
                              if (passcodeError) setPasscodeError(null);
                            }}
                            placeholder="Enter new passcode"
                            className="font-mono-tech"
                          />
                        </FormField>
                      </div>

                      <div className="border-t border-white/10 pt-4">
                        <Button
                          type="submit"
                          variant="cmsPrimary"
                          size="md"
                          fullWidth
                          loading={isUpdatingPasscode}
                        >
                          {!isUpdatingPasscode && <Sparkles className="h-4 w-4 shrink-0" />}
                          <span>{isUpdatingPasscode ? "Updating" : "Rotate Passcode"}</span>
                        </Button>
                      </div>
                    </form>
                  </SculptedCard>
                )}
              </div>
            )}

            {/* SUB-PAGE 2: APPEARANCE */}
            {activePage === "appearance" && (
              <SculptedCard>
                <SculptedCardHeader
                  icon={Palette}
                  iconVariant="sky"
                  title="Admin Studio Backdrop Theme"
                  subtitle="Applies across Overview, Events, and System Settings (stored in this browser)"
                />

                <div className="grid grid-cols-1 gap-4 @xl:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => {
                      playUiTap();
                      onSelectTheme(false);
                    }}
                    className={`group flex cursor-pointer flex-col overflow-hidden rounded-2xl border text-left transition-all ${
                      !isBlueTheme
                        ? "border-[#fbcfe8] bg-white/10 shadow-[0_12px_32px_rgba(0,0,0,0.3)]"
                        : "border-white/15 bg-black/35 hover:border-white/30"
                    }`}
                  >
                    <div
                      className="h-24 w-full border-b border-white/12"
                      style={{
                        background:
                          "radial-gradient(circle at center, #0b8a78 0%, #044e3b 60%, #011411 100%)",
                      }}
                    />
                    <div className="flex items-center justify-between gap-3 p-4">
                      <div>
                        <p className="font-nav-manrope text-sm font-bold text-white">
                          Classic Emerald-Teal
                        </p>
                        <p className="mt-0.5 font-mono-tech text-[11px] text-white/60">
                          #0B8A78 → #044E3B → #011411
                        </p>
                      </div>
                      {!isBlueTheme && (
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#fbcfe8] text-[#011d17]">
                          <Check className="h-4 w-4" />
                        </span>
                      )}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      playUiTap();
                      onSelectTheme(true);
                    }}
                    className={`group flex cursor-pointer flex-col overflow-hidden rounded-2xl border text-left transition-all ${
                      isBlueTheme
                        ? "border-[#fbcfe8] bg-white/10 shadow-[0_12px_32px_rgba(0,0,0,0.3)]"
                        : "border-white/15 bg-black/35 hover:border-white/30"
                    }`}
                  >
                    <div
                      className="h-24 w-full border-b border-white/12"
                      style={{
                        background:
                          "radial-gradient(circle at center, #0b4f8a 0%, #04294e 60%, #010c14 100%)",
                      }}
                    />
                    <div className="flex items-center justify-between gap-3 p-4">
                      <div>
                        <p className="font-nav-manrope text-sm font-bold text-white">
                          Zero Sapphire-Blue
                        </p>
                        <p className="mt-0.5 font-mono-tech text-[11px] text-white/60">
                          #0B4F8A → #04294E → #010C14
                        </p>
                      </div>
                      {isBlueTheme && (
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#fbcfe8] text-[#011d17]">
                          <Check className="h-4 w-4" />
                        </span>
                      )}
                    </div>
                  </button>
                </div>
              </SculptedCard>
            )}

            {/* SUB-PAGE 3: AUDIT LOG & VAULT EXPORT */}
            {activePage === "audit" && (
              <SculptedCard>
                <SculptedCardHeader
                  icon={Database}
                  iconVariant="emerald"
                  title="Immutable Audit Trail & Vault Backup"
                  subtitle="Every admin event edit, prize sync, invite action, and payout change is logged"
                  action={
                    <Button variant="cmsPrimary" size="sm" onClick={handleDownloadSnapshot}>
                      <Download className="h-3.5 w-3.5" />
                      <span>Export Vault JSON</span>
                    </Button>
                  }
                />

                <div className="mb-3.5 flex flex-col gap-2.5 @3xl:flex-row @3xl:items-center @3xl:justify-between">
                  <div className="min-w-0 max-w-full">
                    <SegmentedTabs
                      items={auditTabs}
                      activeId={auditFilter}
                      onChange={setAuditFilter}
                      ariaLabel="Filter audit logs by action category"
                    />
                  </div>
                  <div className="w-full @3xl:w-64">
                    <Input
                      type="search"
                      shape="pill"
                      icon={Search}
                      value={auditSearch}
                      onChange={(e) => setAuditSearch(e.target.value)}
                      placeholder="Filter audit entries…"
                      aria-label="Filter audit logs"
                    />
                  </div>
                </div>

                {filteredAuditLogs.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/15 bg-black/20 px-6 py-12 text-center">
                    <IconBadge icon={Database} variant="emerald" size="lg" className="mb-3" />
                    <p className="text-sm font-bold text-white">No audit entries match</p>
                    <p className="mt-1 max-w-xs text-xs text-white/60">
                      Try selecting another action category or clearing your search filter.
                    </p>
                  </div>
                ) : (
                  <ScrollArea maxHeightClass="max-h-[460px]" className="space-y-2 pr-1">
                    {filteredAuditLogs.map((log) => (
                      <div
                        key={log.id}
                        className="flex flex-col gap-1.5 rounded-2xl border border-white/12 bg-black/35 px-3.5 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between sm:gap-3"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="shrink-0 rounded-md bg-[#fbcfe8]/15 px-2 py-0.5 font-mono-tech text-[10px] font-bold text-[#fbcfe8] uppercase">
                            {log.action}
                          </span>
                          <span className="truncate text-white/90">{log.summary}</span>
                        </div>
                        <span className="shrink-0 font-mono-tech text-[10px] text-white/55">
                          {new Date(log.atIso).toLocaleString("en-PH", {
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
                )}
              </SculptedCard>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* PASSCODE ROTATION CONFIRMATION MODAL */}
      <ConfirmModal
        open={isPasscodeConfirmOpen}
        onCancel={() => setIsPasscodeConfirmOpen(false)}
        onConfirm={() => void executePasscodeRotate()}
        title="Rotate Organizer Passcode"
        description="Update the Admin Studio organizer passcode? Your previous passcode will stop working immediately once saved."
        icon={KeyRound}
        tone="danger"
        confirmLabel="Rotate Passcode"
        isLoading={isUpdatingPasscode}
      />
    </div>
  );
}
