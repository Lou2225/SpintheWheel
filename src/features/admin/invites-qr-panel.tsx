"use client";

import { Button } from "@/components/ui/button";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { DatePicker, type DatePickerPreset } from "@/components/ui/date-picker";
import { IconBadge } from "@/components/ui/icon-badge";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { ScrollArea } from "@/components/ui/scroll-area";
import { SculptedCard, SculptedCardHeader } from "@/components/ui/sculpted-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { type SegmentedTabItem, SegmentedTabs } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { Tooltip } from "@/components/ui/tooltip";
import {
  createAdminInviteAction,
  createAdminInvitesBulkAction,
  deleteAdminInviteAction,
  regenerateAdminInviteAction,
  updateAdminInviteStatusAction,
} from "@/features/admin/actions";
import { InviteBatchModal } from "@/features/admin/invite-batch-modal";
import {
  buildShareableInviteMessage,
  createBrandedQrPassPng,
  createQrDataUrl,
} from "@/features/admin/qr-pass-canvas";
import type { InviteRecord } from "@/features/spin/server-store";
import {
  CalendarClock,
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  KeyRound,
  Lock,
  MessageSquareText,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  ShieldBan,
  Trash2,
  Users,
} from "lucide-react";
import Link from "next/link";
import { type FormEvent, useCallback, useEffect, useMemo, useState } from "react";

export const INVITE_SESSION_CODES_KEY = "stw_admin_session_invite_codes";

interface InvitesQrPanelProps {
  invites: readonly InviteRecord[];
  eventTitle?: string;
  globalSearch?: string;
  onUpdated: () => Promise<void>;
}

type InviteFilterTab = "all" | "unused" | "used" | "inactive";
type CreateMode = "single" | "bulk";

interface QrPreviewState {
  inviteId: string;
  codeDisplay: string;
  nicknameHint: string;
  expiresAtIso: string | null;
  dataUrl: string;
  url: string;
}

const EXPIRY_PRESETS: readonly DatePickerPreset[] = [
  { label: "+24h", offsetDays: 1 },
  { label: "+7d", offsetDays: 7 },
  { label: "+30d", offsetDays: 30 },
  { label: "No expiry", offsetDays: null },
];

function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getDefaultExpiryDate(): string {
  const d = new Date();
  d.setDate(d.getDate() + 30);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function isMaskedCode(code: string): boolean {
  return code.includes("•") || code.includes("*");
}

function readSessionPlaintextMap(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.sessionStorage.getItem(INVITE_SESSION_CODES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object" ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function writeSessionPlaintextMap(map: Record<string, string>): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(INVITE_SESSION_CODES_KEY, JSON.stringify(map));
  } catch {
    // Ignore sessionStorage errors
  }
}

/**
 * Module 03 — Invite Links & Printable QR Pass Studio (`/admin`):
 * - Single & Bulk invite generator with custom `<DatePicker />` and quick expiry presets
 * - Session-scoped plaintext code memory (never persists plaintext codes to Postgres)
 * - Hashed-row protection with 1-click Regenerate Link, Branded QR Pass PNG download,
 *   ready-to-send Chat Message copy, Opened/Unopened telemetry, +7d Extend, Revoke/Restore, & Delete
 */
export function InvitesQrPanel({
  invites,
  eventTitle = "Spin the Wheel",
  globalSearch = "",
  onUpdated,
}: InvitesQrPanelProps) {
  const { toast } = useToast();
  const todayIso = useMemo(() => getTodayIsoDate(), []);

  const [createMode, setCreateMode] = useState<CreateMode>("single");
  const [nicknameHint, setNicknameHint] = useState("");
  const [bulkRecipientsText, setBulkRecipientsText] = useState("");
  const [expiresDate, setExpiresDate] = useState<string>(() => getDefaultExpiryDate());
  const [filterTab, setFilterTab] = useState<InviteFilterTab>("all");

  const [sessionCodes, setSessionCodes] = useState<Record<string, string>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [qrPreview, setQrPreview] = useState<QrPreviewState | null>(null);
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [isDownloadingPass, setIsDownloadingPass] = useState(false);

  const [batchModalInvites, setBatchModalInvites] = useState<InviteRecord[]>([]);
  const [isBatchModalOpen, setIsBatchModalOpen] = useState(false);

  const [isCreating, setIsCreating] = useState(false);
  const [confirmInviteAction, setConfirmInviteAction] = useState<{
    inviteId: string;
    codeDisplay: string;
    nicknameHint: string;
    action: "revoke" | "restore" | "extend7d" | "regenerate" | "delete";
  } | null>(null);
  const [isUpdatingInvite, setIsUpdatingInvite] = useState(false);

  useEffect(() => {
    setSessionCodes(readSessionPlaintextMap());
  }, []);

  const rememberPlaintextCodes = useCallback((records: readonly InviteRecord[]) => {
    setSessionCodes((prev) => {
      const next = { ...prev };
      for (const rec of records) {
        if (!isMaskedCode(rec.codeDisplay)) {
          next[rec.id] = rec.codeDisplay;
        }
      }
      writeSessionPlaintextMap(next);
      return next;
    });
  }, []);

  const resolvePlaintextCode = useCallback(
    (inv: InviteRecord): string | null => {
      const fromSession = sessionCodes[inv.id];
      if (fromSession && !isMaskedCode(fromSession)) {
        return fromSession;
      }
      if (!isMaskedCode(inv.codeDisplay)) {
        return inv.codeDisplay;
      }
      return null;
    },
    [sessionCodes],
  );

  const getInviteUrl = useCallback((codeDisplay: string) => {
    const origin = typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";
    return `${origin}/s/${codeDisplay}`;
  }, []);

  const isInviteExpired = (inv: InviteRecord) =>
    inv.expiresAtIso !== null && new Date(inv.expiresAtIso).getTime() < Date.now();

  const parsedBulkNames = useMemo(
    () =>
      bulkRecipientsText
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean),
    [bulkRecipientsText],
  );

  const createModeTabs: readonly SegmentedTabItem<CreateMode>[] = [
    { id: "single", label: "Single" },
    { id: "bulk", label: "Bulk List", count: parsedBulkNames.length || undefined },
  ];

  const filterTabs: readonly SegmentedTabItem<InviteFilterTab>[] = [
    { id: "all", label: "All", count: invites.length },
    {
      id: "unused",
      label: "Active",
      count: invites.filter((i) => i.status === "unused" && !isInviteExpired(i)).length,
    },
    {
      id: "used",
      label: "Used",
      count: invites.filter((i) => i.status === "used").length,
    },
    {
      id: "inactive",
      label: "Expired / Revoked",
      count: invites.filter(
        (i) => i.status === "revoked" || (i.status === "unused" && isInviteExpired(i)),
      ).length,
    },
  ];

  const filteredInvites = invites.filter((inv) => {
    const expired = isInviteExpired(inv);
    if (filterTab === "unused" && !(inv.status === "unused" && !expired)) {
      return false;
    }
    if (filterTab === "used" && inv.status !== "used") {
      return false;
    }
    if (
      filterTab === "inactive" &&
      !(inv.status === "revoked" || (inv.status === "unused" && expired))
    ) {
      return false;
    }
    if (globalSearch.trim()) {
      const q = globalSearch.toLowerCase();
      const visibleCode = (resolvePlaintextCode(inv) ?? inv.codeDisplay).toLowerCase();
      return visibleCode.includes(q) || inv.nicknameHint.toLowerCase().includes(q);
    }
    return true;
  });

  const handleShowQr = useCallback(
    async (invite: InviteRecord, plaintextCode: string, openModal = true) => {
      const url = getInviteUrl(plaintextCode);
      try {
        const dataUrl = await createQrDataUrl(url);
        setQrPreview({
          inviteId: invite.id,
          codeDisplay: plaintextCode,
          nicknameHint: invite.nicknameHint,
          expiresAtIso: invite.expiresAtIso,
          dataUrl,
          url,
        });
        if (openModal) {
          setIsQrModalOpen(true);
        }
      } catch {
        toast({ message: "Unable to render QR pass preview.", variant: "error" });
      }
    },
    [getInviteUrl, toast],
  );

  const handleCreateSingle = async (e: FormEvent) => {
    e.preventDefault();
    setIsCreating(true);
    const expiresAtIso = expiresDate
      ? new Date(`${expiresDate}T23:59:59+08:00`).toISOString()
      : null;

    const res = await createAdminInviteAction({
      nicknameHint: nicknameHint.trim() || "Guest Invitee",
      expiresAtIso,
    });
    setIsCreating(false);

    if (res.ok) {
      rememberPlaintextCodes([res.data]);
      setNicknameHint("");
      await onUpdated();
      await handleShowQr(res.data, res.data.codeDisplay, false);
      toast(`Invite ${res.data.codeDisplay} generated and QR pass ready.`);
    } else {
      toast({ message: res.error, variant: "error" });
    }
  };

  const handleCreateBulk = async (e: FormEvent) => {
    e.preventDefault();
    if (parsedBulkNames.length === 0) {
      toast({ message: "Enter at least one recipient name (one per line).", variant: "warning" });
      return;
    }
    if (parsedBulkNames.length > 50) {
      toast({ message: "Maximum 50 invite links per batch.", variant: "warning" });
      return;
    }

    setIsCreating(true);
    const expiresAtIso = expiresDate
      ? new Date(`${expiresDate}T23:59:59+08:00`).toISOString()
      : null;

    const res = await createAdminInvitesBulkAction({
      recipients: parsedBulkNames,
      expiresAtIso,
    });
    setIsCreating(false);

    if (res.ok) {
      rememberPlaintextCodes(res.data);
      setBulkRecipientsText("");
      await onUpdated();
      setBatchModalInvites(res.data);
      setIsBatchModalOpen(true);
      const first = res.data[0];
      if (first) {
        await handleShowQr(first, first.codeDisplay, false);
      }
      toast(`Generated ${res.data.length} unique invite passes.`);
    } else {
      toast({ message: res.error, variant: "error" });
    }
  };

  const handleCopyText = async (key: string, text: string, successMsg: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
      toast(successMsg);
    } catch {
      toast({ message: "Unable to access clipboard.", variant: "error" });
    }
  };

  const handleDownloadBrandedPass = async (preview: QrPreviewState) => {
    setIsDownloadingPass(true);
    try {
      const pngUrl = await createBrandedQrPassPng({
        eventTitle,
        nicknameHint: preview.nicknameHint,
        codeDisplay: preview.codeDisplay,
        url: preview.url,
        expiresAtIso: preview.expiresAtIso,
      });
      const link = document.createElement("a");
      link.download = `invite-pass-${preview.codeDisplay}.png`;
      link.href = pngUrl;
      link.click();
      toast(`Downloaded branded QR pass for ${preview.nicknameHint}.`);
    } finally {
      setIsDownloadingPass(false);
    }
  };

  const executeInviteAction = useCallback(async () => {
    if (!confirmInviteAction) return;
    setIsUpdatingInvite(true);
    const { inviteId, action, codeDisplay, nicknameHint: targetName } = confirmInviteAction;

    if (action === "regenerate") {
      const res = await regenerateAdminInviteAction(inviteId);
      setIsUpdatingInvite(false);
      setConfirmInviteAction(null);
      if (res.ok) {
        rememberPlaintextCodes([res.data]);
        await onUpdated();
        await handleShowQr(res.data, res.data.codeDisplay, false);
        toast(`New link ${res.data.codeDisplay} generated for ${targetName}.`);
      } else {
        toast({ message: res.error, variant: "error" });
      }
      return;
    }

    if (action === "delete") {
      const res = await deleteAdminInviteAction(inviteId);
      setIsUpdatingInvite(false);
      setConfirmInviteAction(null);
      if (res.ok) {
        setSessionCodes((prev) => {
          const next = { ...prev };
          delete next[inviteId];
          writeSessionPlaintextMap(next);
          return next;
        });
        if (qrPreview?.inviteId === inviteId) {
          setQrPreview(null);
        }
        await onUpdated();
        toast(`Deleted unused invite for ${targetName}.`);
      } else {
        toast({ message: res.error, variant: "error" });
      }
      return;
    }

    const res = await updateAdminInviteStatusAction({ inviteId, action });
    setIsUpdatingInvite(false);
    setConfirmInviteAction(null);
    await onUpdated();
    if (res.ok) {
      toast(
        action === "revoke"
          ? `Invite ${codeDisplay} revoked.`
          : action === "restore"
            ? `Invite ${codeDisplay} restored.`
            : `Extended ${codeDisplay} expiration by 7 days.`,
      );
    } else {
      toast({ message: res.error, variant: "error" });
    }
  }, [
    confirmInviteAction,
    handleShowQr,
    onUpdated,
    qrPreview?.inviteId,
    rememberPlaintextCodes,
    toast,
  ]);

  return (
    <div className="flex flex-col gap-4 xl:min-h-0 xl:flex-1">
      <div className="grid grid-cols-1 gap-5 xl:min-h-0 xl:flex-1 xl:grid-cols-12 xl:grid-rows-[minmax(0,1fr)]">
        {/* LEFT 8 COLS: Create Invite Card + Filtered Invites List */}
        <div className="flex flex-col gap-4 xl:col-span-8 xl:min-h-0">
          <SculptedCard className="shrink-0">
            <SculptedCardHeader
              icon={createMode === "single" ? KeyRound : Users}
              iconVariant="gold"
              title="Generate One-Time Invite Links & QR Passes"
              subtitle="Creates 50-bit high-entropy SHA-256 hashed codes with custom expiration"
              tooltip="Plaintext invite links are held only in your active browser session — Postgres stores only the SHA-256 hash."
              action={
                <SegmentedTabs
                  items={createModeTabs}
                  activeId={createMode}
                  onChange={setCreateMode}
                  ariaLabel="Invite creation mode"
                />
              }
            />

            {createMode === "single" ? (
              <form
                onSubmit={handleCreateSingle}
                className="grid grid-cols-1 items-center gap-3 sm:grid-cols-12"
              >
                <div className="sm:col-span-5">
                  <Input
                    type="text"
                    value={nicknameHint}
                    onChange={(e) => setNicknameHint(e.target.value)}
                    placeholder="Recipient / Nickname (e.g. Pia Santos)"
                    aria-label="Recipient nickname hint"
                  />
                </div>
                <div className="sm:col-span-4">
                  <DatePicker
                    value={expiresDate}
                    onChange={setExpiresDate}
                    minDate={todayIso}
                    placeholder="No expiry"
                    ariaLabel="Invite expiration date"
                    presets={EXPIRY_PRESETS}
                  />
                </div>
                <div className="sm:col-span-3">
                  <Button
                    type="submit"
                    variant="cmsPrimary"
                    size="md"
                    fullWidth
                    disabled={isCreating}
                  >
                    <Plus className="h-4 w-4 shrink-0" />
                    <span>{isCreating ? "Creating…" : "Generate"}</span>
                  </Button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleCreateBulk} className="space-y-3">
                <textarea
                  rows={3}
                  value={bulkRecipientsText}
                  onChange={(e) => setBulkRecipientsText(e.target.value)}
                  placeholder={
                    "Paste one recipient name per line (up to 50), e.g.\nAte Mia\nKuya Josh\nBaby Liam"
                  }
                  aria-label="Bulk recipient names"
                  className="w-full resize-none rounded-xl border border-white/15 bg-black/35 px-3.5 py-2.5 text-xs text-white placeholder:text-white/40 focus:border-[#fbcfe8]/70 focus:outline-none focus:ring-2 focus:ring-[#fbcfe8]/20"
                />
                <div className="grid grid-cols-1 items-center gap-3 sm:grid-cols-12">
                  <div className="sm:col-span-5">
                    <DatePicker
                      value={expiresDate}
                      onChange={setExpiresDate}
                      minDate={todayIso}
                      placeholder="No expiry"
                      ariaLabel="Batch expiration date"
                      presets={EXPIRY_PRESETS}
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <p className="font-mono-tech text-[11px] text-white/65">
                      {parsedBulkNames.length === 0
                        ? "Enter names above (max 50)"
                        : `${parsedBulkNames.length} ${parsedBulkNames.length === 1 ? "invite" : "invites"} ready`}
                    </p>
                  </div>
                  <div className="sm:col-span-3">
                    <Button
                      type="submit"
                      variant="cmsPrimary"
                      size="md"
                      fullWidth
                      disabled={isCreating || parsedBulkNames.length === 0}
                    >
                      <Plus className="h-4 w-4 shrink-0" />
                      <span>
                        {isCreating
                          ? "Creating…"
                          : `Generate${parsedBulkNames.length > 0 ? ` (${parsedBulkNames.length})` : ""}`}
                      </span>
                    </Button>
                  </div>
                </div>
              </form>
            )}
          </SculptedCard>

          <SculptedCard className="flex flex-col xl:min-h-0 xl:flex-1">
            <div className="mb-3.5 flex shrink-0 flex-wrap items-center justify-between gap-2.5">
              <SegmentedTabs
                items={filterTabs}
                activeId={filterTab}
                onChange={setFilterTab}
                ariaLabel="Filter invites by lifecycle status"
              />
              {invites.length > 0 && (
                <span className="font-mono-tech text-[11px] text-white/55">
                  Showing {filteredInvites.length} of {invites.length}
                </span>
              )}
            </div>

            {filteredInvites.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-white/15 bg-black/20 px-6 py-12 text-center">
                <IconBadge icon={QrCode} variant="gold" size="lg" className="mb-3" />
                <p className="text-sm font-bold text-white">
                  {invites.length === 0
                    ? "No invite links generated yet"
                    : "No invites match this filter"}
                </p>
                <p className="mt-1 max-w-xs text-xs leading-relaxed text-white/60">
                  {invites.length === 0
                    ? "Create a single invite or paste a list of names above to generate one-time links and printable QR passes."
                    : "Try switching filter tabs or clearing your search query."}
                </p>
              </div>
            ) : (
              <ScrollArea
                maxHeightClass="max-h-[420px] xl:max-h-none"
                className="min-h-0 flex-1 space-y-2.5 pr-1"
              >
                {filteredInvites.map((inv) => {
                  const plaintextCode = resolvePlaintextCode(inv);
                  const visibleCode = plaintextCode ?? inv.codeDisplay;
                  const isExpired = isInviteExpired(inv);
                  const badgeVariant =
                    inv.status === "used"
                      ? "success"
                      : inv.status === "revoked" || isExpired
                        ? "danger"
                        : "info";
                  const badgeText = isExpired && inv.status === "unused" ? "expired" : inv.status;
                  const isSelectedInDock = qrPreview?.inviteId === inv.id;

                  return (
                    <div
                      key={inv.id}
                      className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 transition-colors ${
                        isSelectedInDock
                          ? "border-[#fbcfe8]/50 bg-white/[0.08]"
                          : "border-white/15 bg-black/35 hover:border-white/28"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <IconBadge
                          icon={plaintextCode ? QrCode : Lock}
                          variant={
                            inv.status === "used"
                              ? "emerald"
                              : inv.status === "revoked" || isExpired
                                ? "rose"
                                : "gold"
                          }
                          size="md"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-display-condensed text-lg font-bold tracking-wider text-[#fbcfe8]">
                              {visibleCode}
                            </span>
                            <StatusBadge variant={badgeVariant} dot>
                              {badgeText}
                            </StatusBadge>
                            {inv.status === "unused" && !isExpired && (
                              <span
                                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono-tech text-[10px] font-semibold ${
                                  inv.firstOpenedAtIso
                                    ? "border-sky-400/35 bg-sky-500/15 text-sky-200"
                                    : "border-white/12 bg-white/[0.05] text-white/55"
                                }`}
                              >
                                <Eye className="h-2.5 w-2.5" />
                                <span>{inv.firstOpenedAtIso ? "Opened" : "Unopened"}</span>
                              </span>
                            )}
                          </div>
                          <p className="truncate text-xs font-bold text-white">
                            {inv.nicknameHint}
                          </p>
                          <p className="font-mono-tech text-[11px] text-white/60">
                            Expires:{" "}
                            {inv.expiresAtIso
                              ? new Date(inv.expiresAtIso).toLocaleDateString("en-PH", {
                                  month: "short",
                                  day: "numeric",
                                  year: "numeric",
                                  timeZone: "Asia/Manila",
                                })
                              : "Never"}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {plaintextCode ? (
                          <>
                            <Button
                              variant="cmsPill"
                              size="sm"
                              onClick={() =>
                                handleCopyText(
                                  `link-${inv.id}`,
                                  getInviteUrl(plaintextCode),
                                  `Invite link ${plaintextCode} copied.`,
                                )
                              }
                            >
                              {copiedKey === `link-${inv.id}` ? (
                                <>
                                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                                  <span>Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3.5 w-3.5 text-[#fbcfe8]" />
                                  <span>Link</span>
                                </>
                              )}
                            </Button>

                            <Tooltip content="Copy ready-to-send chat message">
                              <Button
                                variant="cmsPill"
                                size="sm"
                                onClick={() =>
                                  handleCopyText(
                                    `msg-${inv.id}`,
                                    buildShareableInviteMessage({
                                      eventTitle,
                                      nicknameHint: inv.nicknameHint,
                                      codeDisplay: plaintextCode,
                                      url: getInviteUrl(plaintextCode),
                                    }),
                                    `Shareable message copied for ${inv.nicknameHint}.`,
                                  )
                                }
                              >
                                {copiedKey === `msg-${inv.id}` ? (
                                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                                ) : (
                                  <MessageSquareText className="h-3.5 w-3.5 text-emerald-300" />
                                )}
                                <span>Msg</span>
                              </Button>
                            </Tooltip>

                            <Button
                              variant="cmsPill"
                              size="sm"
                              onClick={() => handleShowQr(inv, plaintextCode, true)}
                            >
                              <QrCode className="h-3.5 w-3.5 text-[#fbcfe8]" />
                              <span>QR</span>
                            </Button>

                            <Button variant="cmsPrimary" size="sm" asChild>
                              <Link href={`/s/${plaintextCode}`}>
                                <ExternalLink className="h-3.5 w-3.5" />
                                <span>Open</span>
                              </Link>
                            </Button>
                          </>
                        ) : (
                          inv.status !== "used" && (
                            <Tooltip content="Code is SHA-256 hashed in Postgres. Regenerate to issue a fresh link & QR pass.">
                              <Button
                                variant="cmsPill"
                                size="sm"
                                onClick={() =>
                                  setConfirmInviteAction({
                                    inviteId: inv.id,
                                    codeDisplay: visibleCode,
                                    nicknameHint: inv.nicknameHint,
                                    action: "regenerate",
                                  })
                                }
                              >
                                <RefreshCw className="h-3.5 w-3.5 text-[#fbcfe8]" />
                                <span>Regenerate Link</span>
                              </Button>
                            </Tooltip>
                          )
                        )}

                        {inv.status !== "used" && (
                          <Tooltip content="Extend expiration by 7 days">
                            <Button
                              variant="cmsPill"
                              size="sm"
                              onClick={() =>
                                setConfirmInviteAction({
                                  inviteId: inv.id,
                                  codeDisplay: visibleCode,
                                  nicknameHint: inv.nicknameHint,
                                  action: "extend7d",
                                })
                              }
                            >
                              <CalendarClock className="h-3.5 w-3.5 text-sky-300" />
                              <span>+7d</span>
                            </Button>
                          </Tooltip>
                        )}

                        {inv.status === "unused" ? (
                          <Button
                            variant="dangerPill"
                            size="sm"
                            onClick={() =>
                              setConfirmInviteAction({
                                inviteId: inv.id,
                                codeDisplay: visibleCode,
                                nicknameHint: inv.nicknameHint,
                                action: "revoke",
                              })
                            }
                          >
                            <ShieldBan className="h-3.5 w-3.5" />
                            <span>Revoke</span>
                          </Button>
                        ) : inv.status === "revoked" ? (
                          <Button
                            variant="cmsPill"
                            size="sm"
                            onClick={() =>
                              setConfirmInviteAction({
                                inviteId: inv.id,
                                codeDisplay: visibleCode,
                                nicknameHint: inv.nicknameHint,
                                action: "restore",
                              })
                            }
                          >
                            <RotateCcw className="h-3.5 w-3.5 text-emerald-400" />
                            <span>Restore</span>
                          </Button>
                        ) : null}

                        {inv.status !== "used" && (
                          <Tooltip content="Delete unused invite">
                            <Button
                              variant="dangerPill"
                              size="sm"
                              aria-label={`Delete invite for ${inv.nicknameHint}`}
                              onClick={() =>
                                setConfirmInviteAction({
                                  inviteId: inv.id,
                                  codeDisplay: visibleCode,
                                  nicknameHint: inv.nicknameHint,
                                  action: "delete",
                                })
                              }
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </Tooltip>
                        )}
                      </div>
                    </div>
                  );
                })}
              </ScrollArea>
            )}
          </SculptedCard>
        </div>

        {/* RIGHT 4 COLS: Sticky Desktop Branded Printable QR Invite Pass Dock */}
        <aside className="xl:col-span-4 xl:min-h-0">
          <SculptedCard
            variant="gold"
            className="flex flex-col items-center text-center xl:max-h-full xl:overflow-y-auto"
          >
            <SculptedCardHeader
              icon={QrCode}
              iconVariant="gold"
              title="Branded QR Invite Pass"
              subtitle="Download a print-ready pass card or share straight in chat"
              tooltip="Generated invites appear here automatically. Older hashed invites can be regenerated to create a fresh QR pass."
              className="w-full"
            />

            {qrPreview ? (
              <div className="flex w-full flex-col items-center">
                <p className="font-mono-tech text-[10px] font-bold tracking-widest text-[#fbcfe8] uppercase">
                  {eventTitle}
                </p>
                <p className="mt-0.5 mb-3 text-sm font-extrabold text-white">
                  {qrPreview.nicknameHint}
                </p>

                <div className="rounded-2xl border-2 border-[#fbcfe8] bg-white p-3.5 shadow-xl">
                  <img
                    src={qrPreview.dataUrl}
                    alt={`QR Code for ${qrPreview.codeDisplay}`}
                    className="h-44 w-44"
                  />
                </div>

                <p className="mt-3 font-display-condensed text-2xl font-bold tracking-widest text-[#fbcfe8]">
                  {qrPreview.codeDisplay}
                </p>
                <p className="mt-1 break-all font-mono-tech text-[10px] text-white/65">
                  {qrPreview.url}
                </p>

                <div className="mt-4 grid w-full grid-cols-2 gap-2">
                  <Button
                    variant="cmsPill"
                    size="sm"
                    fullWidth
                    onClick={() =>
                      handleCopyText(
                        `dock-link-${qrPreview.inviteId}`,
                        qrPreview.url,
                        `Invite link ${qrPreview.codeDisplay} copied.`,
                      )
                    }
                  >
                    <Copy className="h-3.5 w-3.5 text-[#fbcfe8]" />
                    <span>Copy Link</span>
                  </Button>
                  <Button
                    variant="cmsPill"
                    size="sm"
                    fullWidth
                    onClick={() =>
                      handleCopyText(
                        `dock-msg-${qrPreview.inviteId}`,
                        buildShareableInviteMessage({
                          eventTitle,
                          nicknameHint: qrPreview.nicknameHint,
                          codeDisplay: qrPreview.codeDisplay,
                          url: qrPreview.url,
                        }),
                        `Chat invitation copied for ${qrPreview.nicknameHint}.`,
                      )
                    }
                  >
                    <MessageSquareText className="h-3.5 w-3.5 text-emerald-300" />
                    <span>Copy Msg</span>
                  </Button>
                </div>

                <Button
                  variant="cmsPrimary"
                  size="md"
                  fullWidth
                  disabled={isDownloadingPass}
                  className="mt-2"
                  onClick={() => handleDownloadBrandedPass(qrPreview)}
                >
                  <Download className="h-4 w-4 shrink-0" />
                  <span>{isDownloadingPass ? "Rendering Card…" : "Download Branded Pass PNG"}</span>
                </Button>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-10 text-center">
                <IconBadge icon={QrCode} variant="gold" size="lg" className="mb-3" />
                <p className="text-xs font-semibold text-white/85">No QR pass selected</p>
                <p className="mt-1 max-w-[230px] text-[11px] leading-relaxed text-white/60">
                  Generate a new invite or click <strong className="text-white">QR</strong> on any
                  active invite in this session to preview and download its branded card.
                </p>
              </div>
            )}
          </SculptedCard>
        </aside>
      </div>

      {/* Mobile / Quick QR Pass Modal */}
      <Modal
        open={isQrModalOpen && Boolean(qrPreview)}
        onClose={() => setIsQrModalOpen(false)}
        title={qrPreview ? `QR Pass • ${qrPreview.codeDisplay}` : "QR Pass"}
        subtitle={qrPreview ? `${eventTitle} — ${qrPreview.nicknameHint}` : undefined}
        size="sm"
        footer={
          qrPreview ? (
            <>
              <Button
                variant="cmsPill"
                size="sm"
                onClick={() =>
                  handleCopyText(
                    `modal-msg-${qrPreview.inviteId}`,
                    buildShareableInviteMessage({
                      eventTitle,
                      nicknameHint: qrPreview.nicknameHint,
                      codeDisplay: qrPreview.codeDisplay,
                      url: qrPreview.url,
                    }),
                    `Chat invitation copied for ${qrPreview.nicknameHint}.`,
                  )
                }
              >
                <MessageSquareText className="h-3.5 w-3.5 text-emerald-300" />
                <span>Copy Message</span>
              </Button>
              <Button
                variant="cmsPrimary"
                size="sm"
                disabled={isDownloadingPass}
                onClick={() => handleDownloadBrandedPass(qrPreview)}
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download Pass PNG</span>
              </Button>
            </>
          ) : null
        }
      >
        {qrPreview && (
          <div className="flex flex-col items-center text-center">
            <div className="rounded-2xl border-2 border-[#fbcfe8] bg-white p-4 shadow-xl">
              <img
                src={qrPreview.dataUrl}
                alt={`QR Pass for ${qrPreview.codeDisplay}`}
                className="h-52 w-52"
              />
            </div>
            <p className="mt-3 font-display-condensed text-2xl font-bold tracking-widest text-[#fbcfe8]">
              {qrPreview.codeDisplay}
            </p>
            <p className="mt-1 break-all font-mono-tech text-[11px] text-white/65">
              {qrPreview.url}
            </p>
          </div>
        )}
      </Modal>

      {/* Bulk Generation Results Modal */}
      <InviteBatchModal
        open={isBatchModalOpen}
        onClose={() => setIsBatchModalOpen(false)}
        invites={batchModalInvites}
        eventTitle={eventTitle}
        getInviteUrl={getInviteUrl}
      />

      {/* Invite Lifecycle Action Confirmation Modal */}
      <ConfirmModal
        open={confirmInviteAction !== null}
        onCancel={() => setConfirmInviteAction(null)}
        onConfirm={executeInviteAction}
        isLoading={isUpdatingInvite}
        title={
          confirmInviteAction?.action === "revoke"
            ? "Revoke Invite Code"
            : confirmInviteAction?.action === "restore"
              ? "Restore Invite Code"
              : confirmInviteAction?.action === "regenerate"
                ? "Regenerate Invite Link"
                : confirmInviteAction?.action === "delete"
                  ? "Delete Unused Invite"
                  : "Extend Invite Expiration"
        }
        description={
          confirmInviteAction?.action === "revoke"
            ? `Revoke invite ${confirmInviteAction.codeDisplay} (${confirmInviteAction.nicknameHint})? Guests opening this link will no longer be able to spin.`
            : confirmInviteAction?.action === "restore"
              ? `Restore invite ${confirmInviteAction.codeDisplay} (${confirmInviteAction.nicknameHint}) back to active status?`
              : confirmInviteAction?.action === "regenerate"
                ? `Generate a brand-new code & QR pass for ${confirmInviteAction.nicknameHint}? The previous link (${confirmInviteAction.codeDisplay}) will stop working immediately.`
                : confirmInviteAction?.action === "delete"
                  ? `Permanently delete unused invite ${confirmInviteAction.codeDisplay} (${confirmInviteAction.nicknameHint})? This action is recorded in the audit log.`
                  : `Extend invite ${confirmInviteAction?.codeDisplay ?? ""} (${confirmInviteAction?.nicknameHint ?? ""}) by 7 additional days?`
        }
        icon={
          confirmInviteAction?.action === "revoke"
            ? ShieldBan
            : confirmInviteAction?.action === "restore"
              ? RotateCcw
              : confirmInviteAction?.action === "regenerate"
                ? RefreshCw
                : confirmInviteAction?.action === "delete"
                  ? Trash2
                  : CalendarClock
        }
        tone={
          confirmInviteAction?.action === "revoke" || confirmInviteAction?.action === "delete"
            ? "danger"
            : "default"
        }
        confirmLabel={
          confirmInviteAction?.action === "revoke"
            ? "Yes, Revoke Invite"
            : confirmInviteAction?.action === "restore"
              ? "Yes, Restore Invite"
              : confirmInviteAction?.action === "regenerate"
                ? "Yes, Regenerate Link"
                : confirmInviteAction?.action === "delete"
                  ? "Yes, Delete Invite"
                  : "Extend +7 Days"
        }
      />
    </div>
  );
}
