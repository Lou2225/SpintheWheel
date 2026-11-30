"use client";

import { Button } from "@/components/ui/button";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { FormField } from "@/components/ui/form-field";
import { IconBadge, type IconBadgeProps } from "@/components/ui/icon-badge";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { SculptedCard } from "@/components/ui/sculpted-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { SwitchRow } from "@/components/ui/switch";
import { useToast } from "@/components/ui/toast";
import { InfoTooltip } from "@/components/ui/tooltip";
import { updateAdminEventConfigAction, updateAdminPasscodeAction } from "@/features/admin/actions";
import type {
  AdminParticipantRecord,
  AuditLogEntry,
  DynamicEventConfig,
  InviteRecord,
} from "@/features/spin/server-store";
import { useStageDirector } from "@/features/spin/stage-director-context";
import { playUiTap } from "@/lib/audio/sound-effects";
import {
  Check,
  CheckCircle2,
  ChevronRight,
  Database,
  Download,
  KeyRound,
  Lock,
  type LucideIcon,
  Palette,
  ShieldCheck,
  Sparkles,
  Volume2,
  Wifi,
} from "lucide-react";
import { type FormEvent, type ReactNode, useCallback, useState } from "react";

interface SettingsSecurityPanelProps {
  event: DynamicEventConfig;
  invites: readonly InviteRecord[];
  participants: readonly AdminParticipantRecord[];
  auditLogs: readonly AuditLogEntry[];
  isBlueTheme: boolean;
  onSelectTheme: (blue: boolean) => void;
  onLockSession: () => void;
  onUpdated: () => Promise<void>;
}

type SettingSectionId =
  | "credentials"
  | "security-policies"
  | "appearance-theme"
  | "board-audio"
  | "offline-pwa"
  | "database-backups";

interface SettingSubNavCardConfig {
  id: SettingSectionId;
  category: "ACCOUNT & SECURITY" | "STAGE & EXPERIENCE" | "DATA & SYSTEM";
  title: string;
  description: string;
  icon: LucideIcon;
  iconVariant: IconBadgeProps["variant"];
  badgeText: string;
  badgeVariant: "success" | "gold" | "info" | "neutral";
}

const SETTING_CARDS: readonly SettingSubNavCardConfig[] = [
  {
    id: "credentials",
    category: "ACCOUNT & SECURITY",
    title: "Passcode & Organizer Credentials",
    description:
      "Rotate administrator sign-in passcode, active session lock & environment fallback posture",
    icon: KeyRound,
    iconVariant: "gold",
    badgeText: "AUTHENTICATED",
    badgeVariant: "success",
  },
  {
    id: "security-policies",
    category: "ACCOUNT & SECURITY",
    title: "Security & Anti-Abuse Guardrails",
    description:
      "Server-authoritative spin lock, one-spin-per-GCash constraint, RA 10173 privacy masking & audit log",
    icon: ShieldCheck,
    iconVariant: "emerald",
    badgeText: "4 POLICIES ACTIVE",
    badgeVariant: "success",
  },
  {
    id: "appearance-theme",
    category: "STAGE & EXPERIENCE",
    title: "Appearance & Studio Backdrop",
    description:
      "Admin Studio radial backdrop theme (Classic Emerald vs. Zero Sapphire), 3D GPU tier & motion rules",
    icon: Palette,
    iconVariant: "gold",
    badgeText: "PROMPT.MD UI",
    badgeVariant: "gold",
  },
  {
    id: "board-audio",
    category: "STAGE & EXPERIENCE",
    title: "Public Winners Board & Audio Cues",
    description:
      "Winners Board peso amount visibility, optional Guardian field & synthesized 3D wheel sound effects",
    icon: Volume2,
    iconVariant: "sky",
    badgeText: "LIVE SYNC",
    badgeVariant: "info",
  },
  {
    id: "offline-pwa",
    category: "DATA & SYSTEM",
    title: "Offline Cache & PWA Draft Queue",
    description:
      "IndexedDB 24-hour entry draft TTL, automatic reconnection sync outbox & network-only spin safety",
    icon: Wifi,
    iconVariant: "amber",
    badgeText: "24H TTL ACTIVE",
    badgeVariant: "gold",
  },
  {
    id: "database-backups",
    category: "DATA & SYSTEM",
    title: "Telemetry Checkpoints & Audit Stream",
    description:
      "Full JSON event snapshot export, SHA-256 invite verification & immutable administrator audit trail",
    icon: Database,
    iconVariant: "emerald",
    badgeText: "REALTIME",
    badgeVariant: "success",
  },
];

const CATEGORIES = ["ACCOUNT & SECURITY", "STAGE & EXPERIENCE", "DATA & SYSTEM"] as const;

/**
 * Module 05 — System Settings (`/admin?tab=settings`):
 * Uses categorized Sub-Navigation Cards (`ACCOUNT & SECURITY`, `STAGE & EXPERIENCE`, `DATA & SYSTEM`)
 * that expand cleanly on click to reveal Spin-the-Wheel's dedicated settings and security controls.
 */
export function SettingsSecurityPanel({
  event,
  invites,
  participants,
  auditLogs,
  isBlueTheme,
  onSelectTheme,
  onLockSession,
  onUpdated,
}: SettingsSecurityPanelProps) {
  const { refreshPublicEventState } = useStageDirector();
  const { toast } = useToast();

  const [expandedId, setExpandedId] = useState<SettingSectionId | null>("appearance-theme");

  const [showAmounts, setShowAmounts] = useState(event.settings.showAmounts);
  const [soundsEnabled, setSoundsEnabled] = useState(event.settings.soundsEnabled);
  const [showGuardianField, setShowGuardianField] = useState(event.settings.showGuardianField);

  const [currentPasscode, setCurrentPasscode] = useState("");
  const [newPasscode, setNewPasscode] = useState("");
  const [passcodeError, setPasscodeError] = useState<string | null>(null);
  const [isUpdatingPasscode, setIsUpdatingPasscode] = useState(false);
  const [isPasscodeConfirmOpen, setIsPasscodeConfirmOpen] = useState(false);

  const handleToggleCard = (id: SettingSectionId) => {
    playUiTap();
    setExpandedId((prev) => (prev === id ? null : id));
  };

  const handleToggleSetting = async (patch: Partial<DynamicEventConfig["settings"]>) => {
    playUiTap();
    const nextSettings = {
      showAmounts,
      soundsEnabled,
      showGuardianField,
      ...patch,
    };
    setShowAmounts(nextSettings.showAmounts);
    setSoundsEnabled(nextSettings.soundsEnabled);
    setShowGuardianField(nextSettings.showGuardianField);

    const res = await updateAdminEventConfigAction(
      {
        settings: nextSettings,
      },
      event.id || undefined,
    );
    if (res.ok) {
      await refreshPublicEventState();
      await onUpdated();
      toast("Preferences saved and synced to the live stage.");
    }
  };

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
      event,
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

  const renderExpandedBody = (id: SettingSectionId): ReactNode => {
    if (id === "credentials") {
      return (
        <form onSubmit={handlePasscodeRotate} noValidate className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
                onChange={(e) => setCurrentPasscode(e.target.value)}
                placeholder="Enter current passcode (2026)"
                className="font-mono-tech"
              />
            </FormField>

            <FormField htmlFor="set-new-pass" label="New Organizer Passcode (4–32 chars)">
              <Input
                id="set-new-pass"
                type="password"
                value={newPasscode}
                onChange={(e) => setNewPasscode(e.target.value)}
                placeholder="Enter new passcode"
                className="font-mono-tech"
              />
            </FormField>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <Button variant="dangerPill" size="sm" onClick={onLockSession}>
              <Lock className="h-3.5 w-3.5" />
              <span>Lock Current Session Now</span>
            </Button>

            <Button type="submit" variant="cmsPrimary" size="sm" disabled={isUpdatingPasscode}>
              <Sparkles className="h-3.5 w-3.5" />
              <span>{isUpdatingPasscode ? "Updating…" : "Rotate Passcode"}</span>
            </Button>
          </div>
        </form>
      );
    }

    if (id === "security-policies") {
      return (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {[
            {
              title: "Server-Authoritative Spin (fn_spin)",
              desc: "The server selects the winning prize tier; the 3D client only animates to segmentIndex.",
            },
            {
              title: "RA 10173 GCash Privacy Masking",
              desc: "Full GCash numbers stay admin-only; public wall masks numbers as 0917 ••• ••67.",
            },
            {
              title: "Idempotent One-Spin Constraint",
              desc: "Enforces one spin per invite code and per GCash number per event.",
            },
            {
              title: "SHA-256 Hashed Invite Codes",
              desc: "40-bit unambiguous alphabet without 0/O/1/I/L, checked for expiration on load & spin.",
            },
          ].map((rule) => (
            <div
              key={rule.title}
              className="flex items-start gap-2.5 rounded-2xl border border-white/12 bg-black/35 p-3.5"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <div>
                <p className="font-nav-manrope text-xs font-bold text-white">{rule.title}</p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-white/65">{rule.desc}</p>
              </div>
            </div>
          ))}
        </div>
      );
    }

    if (id === "appearance-theme") {
      return (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-mono-tech text-[11px] font-bold tracking-wider text-white/75 uppercase">
              Select Admin Studio Radial Backdrop Preset
            </span>
            <InfoTooltip content="Switches the radial gradient backdrop across the Admin Studio using the prompt.md color presets." />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => {
                playUiTap();
                onSelectTheme(false);
              }}
              className={`flex cursor-pointer items-center justify-between rounded-2xl border p-3.5 text-left transition-all ${
                !isBlueTheme
                  ? "border-[#fbcfe8] bg-white/12 shadow-lg"
                  : "border-white/15 bg-black/35 hover:border-white/30"
              }`}
            >
              <div className="flex items-center gap-3">
                <span
                  className="h-10 w-10 shrink-0 rounded-xl border border-white/25"
                  style={{
                    background:
                      "radial-gradient(circle at center, #0b8a78 0%, #044e3b 60%, #011411 100%)",
                  }}
                />
                <div>
                  <p className="font-nav-manrope text-xs font-bold text-white">
                    Classic Emerald-Teal
                  </p>
                  <p className="font-mono-tech text-[10px] text-white/60">
                    #0B8A78 → #044E3B → #011411
                  </p>
                </div>
              </div>
              {!isBlueTheme && (
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#fbcfe8] text-[#011d17]">
                  <Check className="h-3.5 w-3.5" />
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                playUiTap();
                onSelectTheme(true);
              }}
              className={`flex cursor-pointer items-center justify-between rounded-2xl border p-3.5 text-left transition-all ${
                isBlueTheme
                  ? "border-[#fbcfe8] bg-white/12 shadow-lg"
                  : "border-white/15 bg-black/35 hover:border-white/30"
              }`}
            >
              <div className="flex items-center gap-3">
                <span
                  className="h-10 w-10 shrink-0 rounded-xl border border-white/25"
                  style={{
                    background:
                      "radial-gradient(circle at center, #0b4f8a 0%, #04294e 60%, #010c14 100%)",
                  }}
                />
                <div>
                  <p className="font-nav-manrope text-xs font-bold text-white">
                    Zero Sapphire-Blue
                  </p>
                  <p className="font-mono-tech text-[10px] text-white/60">
                    #0B4F8A → #04294E → #010C14
                  </p>
                </div>
              </div>
              {isBlueTheme && (
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#fbcfe8] text-[#011d17]">
                  <Check className="h-3.5 w-3.5" />
                </span>
              )}
            </button>
          </div>
        </div>
      );
    }

    if (id === "board-audio") {
      return (
        <div className="space-y-2.5">
          <SwitchRow
            title="Show Peso Amounts on Public Winners Board"
            description='Uncheck to display only the prize tier name (e.g. "Gold Tier") publicly.'
            checked={showAmounts}
            onChange={(next) => handleToggleSetting({ showAmounts: next })}
          />

          <SwitchRow
            title="Show Optional Guardian / Representative Field"
            description="Displays the optional guardian input on the guest registration card."
            checked={showGuardianField}
            onChange={(next) => handleToggleSetting({ showGuardianField: next })}
          />

          <SwitchRow
            title="Enable Synthesized 3D Wheel Audio & Win Fanfare"
            description="Plays Web Audio peg ticks synced to wheel rotation and celebratory fanfare on reveal."
            checked={soundsEnabled}
            onChange={(next) => handleToggleSetting({ soundsEnabled: next })}
          />
        </div>
      );
    }

    if (id === "offline-pwa") {
      return (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-white/12 bg-black/35 p-3.5">
            <p className="font-mono-tech text-[10px] font-bold tracking-wider text-[#fbcfe8] uppercase">
              DRAFT STORAGE TTL
            </p>
            <p className="mt-1 font-display-condensed text-2xl font-bold text-white">24 Hours</p>
            <p className="mt-0.5 text-[11px] text-white/65">
              IndexedDB drafts auto-purge after 24h or immediately on spin completion.
            </p>
          </div>

          <div className="rounded-2xl border border-white/12 bg-black/35 p-3.5">
            <p className="font-mono-tech text-[10px] font-bold tracking-wider text-emerald-300 uppercase">
              RECONNECTION AUTO-SYNC
            </p>
            <p className="mt-1 font-display-condensed text-2xl font-bold text-white">Enabled</p>
            <p className="mt-0.5 text-[11px] text-white/65">
              Valid offline registration drafts advance to Confirm automatically when online.
            </p>
          </div>

          <div className="rounded-2xl border border-white/12 bg-black/35 p-3.5">
            <p className="font-mono-tech text-[10px] font-bold tracking-wider text-sky-300 uppercase">
              SPIN & ADMIN NETWORK POLICY
            </p>
            <p className="mt-1 font-display-condensed text-2xl font-bold text-white">
              Network-Only
            </p>
            <p className="mt-0.5 text-[11px] text-white/65">
              Spins and `/admin` mutations never run offline or cache in the service worker.
            </p>
          </div>
        </div>
      );
    }

    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-white/75">
            Export a complete JSON checkpoint of your event configuration, invites, and audit log.
          </p>
          <Button variant="cmsPrimary" size="sm" onClick={handleDownloadSnapshot}>
            <Download className="h-3.5 w-3.5" />
            <span>Export Vault JSON</span>
          </Button>
        </div>

        <ScrollArea maxHeightClass="max-h-44" className="space-y-1.5">
          {auditLogs.map((log) => (
            <div
              key={log.id}
              className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/35 px-3 py-2 text-xs"
            >
              <span className="truncate text-white/90">{log.summary}</span>
              <span className="shrink-0 font-mono-tech text-[10px] text-white/55">
                {new Date(log.atIso).toLocaleTimeString("en-PH", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
            </div>
          ))}
        </ScrollArea>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {CATEGORIES.map((category) => {
        const cards = SETTING_CARDS.filter((c) => c.category === category);
        return (
          <section key={category} className="space-y-2.5">
            <h2 className="px-1 font-mono-tech text-[11px] font-bold tracking-[0.18em] text-white/60 uppercase">
              {category}
            </h2>

            <div className="space-y-2.5">
              {cards.map((card) => {
                const isExpanded = expandedId === card.id;
                return (
                  <SculptedCard
                    key={card.id}
                    variant={isExpanded ? "gold" : "default"}
                    padding="none"
                    className="overflow-hidden"
                  >
                    {/* Sub-Navigation Card Header Button (Matches ?tab=settings screenshot layout) */}
                    <button
                      type="button"
                      onClick={() => handleToggleCard(card.id)}
                      aria-expanded={isExpanded}
                      className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-4 text-left transition-colors hover:bg-white/[0.04] sm:px-5"
                    >
                      <div className="flex min-w-0 items-center gap-3 sm:gap-3.5">
                        <IconBadge icon={card.icon} variant={card.iconVariant} size="lg" />
                        <div className="min-w-0">
                          <p
                            className={`font-nav-manrope text-sm font-bold leading-snug ${
                              isExpanded ? "text-[#fbcfe8]" : "text-white"
                            }`}
                          >
                            {card.title}
                          </p>
                          <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-white/65 sm:line-clamp-1">
                            {card.description}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2.5">
                        <StatusBadge variant={card.badgeVariant} className="hidden sm:inline-flex">
                          {card.badgeText}
                        </StatusBadge>
                        <ChevronRight
                          className={`h-4 w-4 text-white/60 transition-transform duration-200 ${
                            isExpanded ? "rotate-90 text-[#fbcfe8]" : ""
                          }`}
                        />
                      </div>
                    </button>

                    {/* Expandable Interactive Configuration Drawer */}
                    {isExpanded && (
                      <div className="border-t border-white/12 bg-black/25 px-4 py-4 sm:px-5">
                        {renderExpandedBody(card.id)}
                      </div>
                    )}
                  </SculptedCard>
                );
              })}
            </div>
          </section>
        );
      })}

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
