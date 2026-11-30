"use client";

import { Button } from "@/components/ui/button";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { IconBadge } from "@/components/ui/icon-badge";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { ScrollArea } from "@/components/ui/scroll-area";
import { SculptedCard, SculptedCardHeader } from "@/components/ui/sculpted-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { type SegmentedTabItem, SegmentedTabs } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { Tooltip } from "@/components/ui/tooltip";
import { createAdminInviteAction, updateAdminInviteStatusAction } from "@/features/admin/actions";
import type { InviteRecord } from "@/features/spin/server-store";
import {
  CalendarClock,
  Check,
  Copy,
  Download,
  ExternalLink,
  KeyRound,
  Plus,
  QrCode,
  RotateCcw,
  ShieldBan,
} from "lucide-react";
import Link from "next/link";
import QRCode from "qrcode";
import { type FormEvent, useCallback, useState } from "react";

interface InvitesQrPanelProps {
  invites: readonly InviteRecord[];
  globalSearch?: string;
  onUpdated: () => Promise<void>;
}

type InviteFilterTab = "all" | "unused" | "used" | "inactive";

interface QrPreviewState {
  codeDisplay: string;
  nicknameHint: string;
  dataUrl: string;
  url: string;
}

/**
 * Module 03 — Invite Links & Printable QR Pass Cards (`/admin`).
 * Uses unified reusable UI components (`<Button />`, `<Input />`, `<SegmentedTabs />`, `<ScrollArea />`, `<Modal />`, `<Tooltip />`).
 */
export function InvitesQrPanel({ invites, globalSearch = "", onUpdated }: InvitesQrPanelProps) {
  const { toast } = useToast();
  const [nicknameHint, setNicknameHint] = useState("");
  const [expiresDate, setExpiresDate] = useState("2026-12-31");
  const [filterTab, setFilterTab] = useState<InviteFilterTab>("all");
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [qrPreview, setQrPreview] = useState<QrPreviewState | null>(null);
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [confirmInviteAction, setConfirmInviteAction] = useState<{
    inviteId: string;
    codeDisplay: string;
    nicknameHint: string;
    action: "revoke" | "restore" | "extend7d";
  } | null>(null);
  const [isUpdatingInvite, setIsUpdatingInvite] = useState(false);

  const getInviteUrl = (codeDisplay: string) => {
    const origin = typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";
    return `${origin}/s/${codeDisplay}`;
  };

  const isInviteExpired = (inv: InviteRecord) =>
    inv.expiresAtIso !== null && new Date(inv.expiresAtIso).getTime() < Date.now();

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
      return (
        inv.codeDisplay.toLowerCase().includes(q) || inv.nicknameHint.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleCreateInvite = async (e: FormEvent) => {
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
      setNicknameHint("");
      await onUpdated();
      await handleShowQr(res.data, true);
      toast(`Invite ${res.data.codeDisplay} generated and QR pass ready.`);
    } else {
      toast({ message: res.error, variant: "error" });
    }
  };

  const handleCopyInviteLink = async (codeDisplay: string) => {
    const url = getInviteUrl(codeDisplay);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedCode(codeDisplay);
      window.setTimeout(() => setCopiedCode(null), 1800);
      toast(`Invite link ${codeDisplay} copied to clipboard.`);
    } catch {
      toast({ message: "Unable to access clipboard.", variant: "error" });
    }
  };

  const handleShowQr = async (invite: InviteRecord, openModal = true) => {
    const url = getInviteUrl(invite.codeDisplay);
    try {
      const dataUrl = await QRCode.toDataURL(url, {
        width: 260,
        margin: 2,
        color: {
          dark: "#041814",
          light: "#FFFFFF",
        },
      });
      setQrPreview({
        codeDisplay: invite.codeDisplay,
        nicknameHint: invite.nicknameHint,
        dataUrl,
        url,
      });
      if (openModal) {
        setIsQrModalOpen(true);
      }
    } catch {
      // Ignore QR error
    }
  };

  const handleDownloadQr = (preview: QrPreviewState) => {
    const link = document.createElement("a");
    link.download = `invite-${preview.codeDisplay}.png`;
    link.href = preview.dataUrl;
    link.click();
    toast(`Downloaded QR pass for ${preview.codeDisplay}.`);
  };

  const executeInviteStatusChange = useCallback(async () => {
    if (!confirmInviteAction) return;
    setIsUpdatingInvite(true);
    const res = await updateAdminInviteStatusAction({
      inviteId: confirmInviteAction.inviteId,
      action: confirmInviteAction.action,
    });
    setIsUpdatingInvite(false);
    const { action, codeDisplay } = confirmInviteAction;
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
  }, [confirmInviteAction, onUpdated, toast]);

  return (
    <div className="flex flex-col gap-4 xl:min-h-0 xl:flex-1">
      <div className="grid grid-cols-1 gap-5 xl:min-h-0 xl:flex-1 xl:grid-cols-12 xl:grid-rows-[minmax(0,1fr)]">
        {/* LEFT 8 COLS: Create Invite Card + Filtered Invites List */}
        <div className="flex flex-col gap-4 xl:col-span-8 xl:min-h-0">
          <SculptedCard className="shrink-0">
            <SculptedCardHeader
              icon={KeyRound}
              iconVariant="gold"
              title="Generate One-Time Invite Link & QR Pass"
              subtitle="Creates a high-entropy SHA-256 hashed invite code with optional expiration"
              tooltip="Recipients open `/s/CODE`, register with their GCash number, and spin once."
            />
            <form onSubmit={handleCreateInvite} className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <div className="sm:col-span-6">
                <Input
                  type="text"
                  value={nicknameHint}
                  onChange={(e) => setNicknameHint(e.target.value)}
                  placeholder="Recipient / Nickname Hint (e.g. Pia Santos)"
                  aria-label="Recipient nickname hint"
                />
              </div>
              <div className="sm:col-span-3">
                <Input
                  type="date"
                  value={expiresDate}
                  onChange={(e) => setExpiresDate(e.target.value)}
                  aria-label="Invite expiration date"
                  className="font-mono-tech"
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
                  <span>Generate</span>
                </Button>
              </div>
            </form>
          </SculptedCard>

          <SculptedCard className="flex flex-col xl:min-h-0 xl:flex-1">
            <div className="mb-4 flex shrink-0 flex-wrap items-center justify-between gap-2.5">
              <SegmentedTabs
                items={filterTabs}
                activeId={filterTab}
                onChange={setFilterTab}
                ariaLabel="Filter invites by lifecycle status"
              />
            </div>

            <ScrollArea
              maxHeightClass="max-h-[420px] xl:max-h-none"
              className="min-h-0 flex-1 space-y-2.5"
            >
              {filteredInvites.map((inv) => {
                const isExpired = isInviteExpired(inv);
                const badgeVariant =
                  inv.status === "used"
                    ? "success"
                    : inv.status === "revoked" || isExpired
                      ? "danger"
                      : "info";
                const badgeText = isExpired && inv.status === "unused" ? "expired" : inv.status;

                return (
                  <div
                    key={inv.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/15 bg-black/35 px-4 py-3 transition-colors hover:border-white/28"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <IconBadge
                        icon={QrCode}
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
                        <div className="flex items-center gap-2">
                          <span className="font-display-condensed text-lg font-bold tracking-wider text-[#fbcfe8]">
                            {inv.codeDisplay}
                          </span>
                          <StatusBadge variant={badgeVariant} dot>
                            {badgeText}
                          </StatusBadge>
                        </div>
                        <p className="truncate text-xs font-bold text-white">{inv.nicknameHint}</p>
                        <p className="font-mono-tech text-[11px] text-white/60">
                          Expires:{" "}
                          {inv.expiresAtIso
                            ? new Date(inv.expiresAtIso).toLocaleDateString("en-PH", {
                                month: "short",
                                day: "numeric",
                                year: "numeric",
                              })
                            : "Never"}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button
                        variant="cmsPill"
                        size="sm"
                        onClick={() => handleCopyInviteLink(inv.codeDisplay)}
                      >
                        {copiedCode === inv.codeDisplay ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-400" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5 text-[#fbcfe8]" />
                            <span>Copy</span>
                          </>
                        )}
                      </Button>

                      <Button variant="cmsPill" size="sm" onClick={() => handleShowQr(inv, true)}>
                        <QrCode className="h-3.5 w-3.5 text-[#fbcfe8]" />
                        <span>QR Pass</span>
                      </Button>

                      <Tooltip content="Extend expiration by 7 days">
                        <Button
                          variant="cmsPill"
                          size="sm"
                          onClick={() =>
                            setConfirmInviteAction({
                              inviteId: inv.id,
                              codeDisplay: inv.codeDisplay,
                              nicknameHint: inv.nicknameHint,
                              action: "extend7d",
                            })
                          }
                        >
                          <CalendarClock className="h-3.5 w-3.5 text-sky-300" />
                          <span>+7d</span>
                        </Button>
                      </Tooltip>

                      {inv.status !== "revoked" ? (
                        <Button
                          variant="dangerPill"
                          size="sm"
                          onClick={() =>
                            setConfirmInviteAction({
                              inviteId: inv.id,
                              codeDisplay: inv.codeDisplay,
                              nicknameHint: inv.nicknameHint,
                              action: "revoke",
                            })
                          }
                        >
                          <ShieldBan className="h-3.5 w-3.5" />
                          <span>Revoke</span>
                        </Button>
                      ) : (
                        <Button
                          variant="cmsPill"
                          size="sm"
                          onClick={() =>
                            setConfirmInviteAction({
                              inviteId: inv.id,
                              codeDisplay: inv.codeDisplay,
                              nicknameHint: inv.nicknameHint,
                              action: "restore",
                            })
                          }
                        >
                          <RotateCcw className="h-3.5 w-3.5 text-emerald-400" />
                          <span>Restore</span>
                        </Button>
                      )}

                      <Button variant="cmsPrimary" size="sm" asChild>
                        <Link href={`/s/${inv.codeDisplay}`}>
                          <ExternalLink className="h-3.5 w-3.5" />
                          <span>Open</span>
                        </Link>
                      </Button>
                    </div>
                  </div>
                );
              })}
            </ScrollArea>
          </SculptedCard>
        </div>

        {/* RIGHT 4 COLS: Sticky Desktop Printable QR Invite Card Dock */}
        <aside className="xl:col-span-4 xl:min-h-0">
          <SculptedCard
            variant="gold"
            className="flex flex-col items-center text-center xl:max-h-full xl:overflow-y-auto"
          >
            <SculptedCardHeader
              icon={QrCode}
              iconVariant="gold"
              title="Printable QR Invite Pass"
              subtitle="Scan or download for physical or chat sharing"
              tooltip="Select QR Pass on any invite code to preview and download its scannable QR image."
              className="w-full"
            />

            {qrPreview ? (
              <div className="flex w-full flex-col items-center">
                <p className="mb-3 text-sm font-extrabold text-white">{qrPreview.nicknameHint}</p>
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
                    onClick={() => handleCopyInviteLink(qrPreview.codeDisplay)}
                  >
                    <Copy className="h-3.5 w-3.5 text-[#fbcfe8]" />
                    <span>Copy URL</span>
                  </Button>
                  <Button
                    variant="cmsPrimary"
                    size="sm"
                    fullWidth
                    onClick={() => handleDownloadQr(qrPreview)}
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>PNG Pass</span>
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex h-56 flex-col items-center justify-center text-xs text-white/65">
                <IconBadge icon={QrCode} variant="neutral" size="xl" className="mb-3" />
                <span>Select "QR Pass" on any invite row to preview and download its QR card.</span>
              </div>
            )}
          </SculptedCard>
        </aside>
      </div>

      {/* REUSABLE QR CARD PREVIEW MODAL */}
      <Modal
        open={isQrModalOpen && Boolean(qrPreview)}
        onClose={() => setIsQrModalOpen(false)}
        title={qrPreview ? `Invite QR Pass — ${qrPreview.nicknameHint}` : "Invite QR Pass"}
        subtitle={qrPreview?.codeDisplay}
        icon={QrCode}
        iconVariant="gold"
        glowColorHex="#fbcfe8"
        footer={
          qrPreview && (
            <div className="grid grid-cols-2 gap-2.5">
              <Button
                variant="cmsPill"
                size="md"
                fullWidth
                onClick={() => handleCopyInviteLink(qrPreview.codeDisplay)}
              >
                <Copy className="h-3.5 w-3.5 text-[#fbcfe8]" />
                <span>Copy URL</span>
              </Button>
              <Button
                variant="cmsPrimary"
                size="md"
                fullWidth
                onClick={() => handleDownloadQr(qrPreview)}
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download PNG</span>
              </Button>
            </div>
          )
        }
      >
        {qrPreview && (
          <div className="flex flex-col items-center text-center">
            <div className="rounded-2xl border-2 border-[#fbcfe8] bg-white p-4 shadow-xl">
              <img
                src={qrPreview.dataUrl}
                alt={`QR Code for ${qrPreview.codeDisplay}`}
                className="h-48 w-48"
              />
            </div>
            <p className="mt-3 font-display-condensed text-2xl font-bold tracking-widest text-[#fbcfe8]">
              {qrPreview.codeDisplay}
            </p>
            <p className="mt-1 break-all font-mono-tech text-[11px] text-white/70">
              {qrPreview.url}
            </p>
          </div>
        )}
      </Modal>

      {/* INVITE ACTION CONFIRMATION MODAL */}
      <ConfirmModal
        open={Boolean(confirmInviteAction)}
        onCancel={() => setConfirmInviteAction(null)}
        onConfirm={() => void executeInviteStatusChange()}
        title={
          confirmInviteAction?.action === "revoke"
            ? "Revoke Invite Link"
            : confirmInviteAction?.action === "restore"
              ? "Restore Invite Link"
              : "Extend Invite Expiration"
        }
        description={
          confirmInviteAction
            ? confirmInviteAction.action === "revoke"
              ? `Revoke invite ${confirmInviteAction.codeDisplay} (${confirmInviteAction.nicknameHint})? Guests holding this link will no longer be able to register or spin.`
              : confirmInviteAction.action === "restore"
                ? `Restore invite ${confirmInviteAction.codeDisplay} (${confirmInviteAction.nicknameHint}) so the guest can use it again?`
                : `Extend expiration of invite ${confirmInviteAction.codeDisplay} (${confirmInviteAction.nicknameHint}) by 7 days?`
            : undefined
        }
        icon={
          confirmInviteAction?.action === "revoke"
            ? ShieldBan
            : confirmInviteAction?.action === "restore"
              ? RotateCcw
              : CalendarClock
        }
        tone={confirmInviteAction?.action === "revoke" ? "danger" : "default"}
        confirmLabel={
          confirmInviteAction?.action === "revoke"
            ? "Revoke Invite"
            : confirmInviteAction?.action === "restore"
              ? "Restore Invite"
              : "Extend +7 Days"
        }
        isLoading={isUpdatingInvite}
      />
    </div>
  );
}
