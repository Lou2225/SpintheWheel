"use client";

import { Button } from "@/components/ui/button";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { DropdownMenu, type DropdownMenuItem } from "@/components/ui/dropdown";
import { IconBadge } from "@/components/ui/icon-badge";
import { Modal } from "@/components/ui/modal";
import { ScrollArea } from "@/components/ui/scroll-area";
import { SculptedCard, SculptedCardHeader } from "@/components/ui/sculpted-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { type SegmentedTabItem, SegmentedTabs } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { Tooltip } from "@/components/ui/tooltip";
import {
  deleteAdminInviteAction,
  regenerateAdminInviteAction,
  updateAdminInviteStatusAction,
} from "@/features/admin/actions";
import { GenerateInviteModal } from "@/features/admin/generate-invite-modal";
import {
  DEFAULT_INVITE_MESSAGE_TEMPLATE,
  buildShareableInviteMessage,
  createBrandedQrPassPng,
  createQrDataUrl,
} from "@/features/admin/qr-pass-canvas";
import type { InviteRecord } from "@/features/spin/server-store";
import { adminInviteMessageSchema } from "@/lib/validation/admin";
import {
  CalendarClock,
  Check,
  Copy,
  Download,
  ExternalLink,
  Lock,
  MessageSquareText,
  MoreHorizontal,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  ShieldBan,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";

export const INVITE_SESSION_CODES_KEY = "stw_admin_session_invite_codes";
const INVITE_MESSAGE_TEMPLATE_KEY = "stw_admin_invite_msg_template";

interface InvitesQrPanelProps {
  invites: readonly InviteRecord[];
  eventId?: string;
  eventTitle?: string;
  globalSearch?: string;
  onUpdated: () => Promise<void>;
}

type InviteFilterTab = "all" | "unused" | "used" | "inactive";

interface QrPreviewState {
  inviteId: string;
  codeDisplay: string;
  nicknameHint: string;
  expiresAtIso: string | null;
  dataUrl: string;
  url: string;
}

function isMaskedCode(code: string): boolean {
  return code.includes("•") || code.includes("*");
}

function readSessionPlaintextMap(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    const raw =
      window.localStorage.getItem(INVITE_SESSION_CODES_KEY) ??
      window.sessionStorage.getItem(INVITE_SESSION_CODES_KEY);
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
    const serialized = JSON.stringify(map);
    window.localStorage.setItem(INVITE_SESSION_CODES_KEY, serialized);
    window.sessionStorage.setItem(INVITE_SESSION_CODES_KEY, serialized);
  } catch {
    // Ignore storage errors
  }
}

/**
 * Module 03 — Invite Links & Compact Branded QR Pass Studio (`/admin`):
 * - Modal-driven configurable invite generation (nickname, custom/shuffled code, custom `<DatePicker />`)
 * - Minimal decluttered invite cards (1 status pill + Copy/QR + `•••` overflow menu)
 * - Compact, non-scrollable Branded QR Invite Pass dock with branded PNG pass export
 */
export function InvitesQrPanel({
  invites,
  eventId,
  eventTitle = "Spin the Wheel",
  globalSearch = "",
  onUpdated,
}: InvitesQrPanelProps) {
  const { toast } = useToast();

  const [filterTab, setFilterTab] = useState<InviteFilterTab>("all");
  const [sessionCodes, setSessionCodes] = useState<Record<string, string>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [qrPreview, setQrPreview] = useState<QrPreviewState | null>(null);
  const [isGenerateModalOpen, setIsGenerateModalOpen] = useState(false);
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [isDownloadingPass, setIsDownloadingPass] = useState(false);
  const [messageTemplate, setMessageTemplate] = useState<string>(DEFAULT_INVITE_MESSAGE_TEMPLATE);
  const [messageModalState, setMessageModalState] = useState<{
    nicknameHint: string;
    codeDisplay: string;
    url: string;
    draftMessage: string;
    error: string | null;
  } | null>(null);

  const [confirmInviteAction, setConfirmInviteAction] = useState<{
    inviteId: string;
    codeDisplay: string;
    nicknameHint: string;
    action: "revoke" | "restore" | "extend7d" | "regenerate" | "delete";
  } | null>(null);
  const [isUpdatingInvite, setIsUpdatingInvite] = useState(false);

  useEffect(() => {
    setSessionCodes(readSessionPlaintextMap());
    try {
      const savedTemplate = window.localStorage.getItem(INVITE_MESSAGE_TEMPLATE_KEY);
      if (savedTemplate?.trim()) {
        setMessageTemplate(savedTemplate);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const openMessageEditor = useCallback(
    (target: { nicknameHint: string; codeDisplay: string; url: string }) => {
      setMessageModalState({
        ...target,
        draftMessage: buildShareableInviteMessage({
          eventTitle,
          nicknameHint: target.nicknameHint,
          codeDisplay: target.codeDisplay,
          url: target.url,
          template: messageTemplate,
        }),
        error: null,
      });
    },
    [eventTitle, messageTemplate],
  );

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

  const handleSelectQrPreview = useCallback(
    async (invite: InviteRecord, plaintextCode: string, openMobileModal = false) => {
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
        if (openMobileModal && typeof window !== "undefined" && window.innerWidth < 1280) {
          setIsQrModalOpen(true);
        }
      } catch {
        toast({ message: "Unable to render QR pass preview.", variant: "error" });
      }
    },
    [getInviteUrl, toast],
  );

  // Auto-select the first available session invite in the right dock so it's immediately useful
  useEffect(() => {
    if (qrPreview) return;
    for (const inv of invites) {
      const code = resolvePlaintextCode(inv);
      if (code) {
        void handleSelectQrPreview(inv, code, false);
        break;
      }
    }
  }, [invites, qrPreview, resolvePlaintextCode, handleSelectQrPreview]);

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

  const handleInviteCreated = useCallback(
    async (created: InviteRecord) => {
      rememberPlaintextCodes([created]);
      await onUpdated();
      await handleSelectQrPreview(created, created.codeDisplay, true);
      toast(`Invite ${created.codeDisplay} created and ready to share.`);
    },
    [handleSelectQrPreview, onUpdated, rememberPlaintextCodes, toast],
  );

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
        await handleSelectQrPreview(res.data, res.data.codeDisplay, true);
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
    handleSelectQrPreview,
    onUpdated,
    qrPreview?.inviteId,
    rememberPlaintextCodes,
    toast,
  ]);

  const buildRowOverflowItems = (
    inv: InviteRecord,
    plaintextCode: string | null,
    visibleCode: string,
  ): DropdownMenuItem[] => {
    const items: DropdownMenuItem[] = [];

    if (plaintextCode) {
      items.push(
        {
          id: `copy-msg-${inv.id}`,
          label: "Edit & Copy Message",
          icon: MessageSquareText,
          onSelect: () =>
            openMessageEditor({
              nicknameHint: inv.nicknameHint,
              codeDisplay: plaintextCode,
              url: getInviteUrl(plaintextCode),
            }),
        },
        {
          id: `open-link-${inv.id}`,
          label: "Open Invite Link",
          icon: ExternalLink,
          href: `/s/${plaintextCode}`,
        },
      );
    } else if (inv.status !== "used") {
      items.push({
        id: `regen-${inv.id}`,
        label: "Regenerate Link",
        icon: RefreshCw,
        tone: "accent",
        onSelect: () =>
          setConfirmInviteAction({
            inviteId: inv.id,
            codeDisplay: visibleCode,
            nicknameHint: inv.nicknameHint,
            action: "regenerate",
          }),
      });
    }

    if (inv.status !== "used") {
      items.push({
        id: `extend-${inv.id}`,
        label: "Extend +7 Days",
        icon: CalendarClock,
        dividerBefore: items.length > 0,
        onSelect: () =>
          setConfirmInviteAction({
            inviteId: inv.id,
            codeDisplay: visibleCode,
            nicknameHint: inv.nicknameHint,
            action: "extend7d",
          }),
      });
    }

    if (inv.status === "unused") {
      items.push({
        id: `revoke-${inv.id}`,
        label: "Revoke Invite",
        icon: ShieldBan,
        tone: "danger",
        onSelect: () =>
          setConfirmInviteAction({
            inviteId: inv.id,
            codeDisplay: visibleCode,
            nicknameHint: inv.nicknameHint,
            action: "revoke",
          }),
      });
    } else if (inv.status === "revoked") {
      items.push({
        id: `restore-${inv.id}`,
        label: "Restore Invite",
        icon: RotateCcw,
        tone: "accent",
        onSelect: () =>
          setConfirmInviteAction({
            inviteId: inv.id,
            codeDisplay: visibleCode,
            nicknameHint: inv.nicknameHint,
            action: "restore",
          }),
      });
    }

    if (inv.status !== "used") {
      items.push({
        id: `delete-${inv.id}`,
        label: "Delete Unused",
        icon: Trash2,
        tone: "danger",
        dividerBefore: true,
        onSelect: () =>
          setConfirmInviteAction({
            inviteId: inv.id,
            codeDisplay: visibleCode,
            nicknameHint: inv.nicknameHint,
            action: "delete",
          }),
      });
    }

    return items;
  };

  return (
    <div className="@container flex flex-col gap-4 xl:min-h-0 xl:flex-1">
      <div className="grid grid-cols-1 gap-4 @4xl:grid-cols-12 xl:min-h-0 xl:flex-1 xl:grid-rows-[minmax(0,1fr)] xl:gap-5">
        {/* LEFT 8 COLS: Full-Height Invites Directory with Modal Generator Trigger */}
        <SculptedCard className="flex flex-col @4xl:col-span-7 xl:col-span-8 xl:min-h-0">
          <div className="mb-3.5 flex shrink-0 flex-col gap-2.5 @xl:flex-row @xl:items-center @xl:justify-between">
            <div className="min-w-0 max-w-full">
              <SegmentedTabs
                items={filterTabs}
                activeId={filterTab}
                onChange={setFilterTab}
                ariaLabel="Filter invites by lifecycle status"
              />
            </div>
            <Button
              variant="cmsPrimary"
              size="md"
              className="w-full shrink-0 @xl:w-auto"
              onClick={() => setIsGenerateModalOpen(true)}
            >
              <Plus className="h-4 w-4 shrink-0" />
              <span>Generate Invite</span>
            </Button>
          </div>

          {filteredInvites.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-white/15 bg-black/20 px-6 py-12 text-center">
              <IconBadge icon={QrCode} variant="gold" size="lg" className="mb-3" />
              <p className="text-sm font-bold text-white">
                {invites.length === 0
                  ? "No invite links created yet"
                  : "No invites match this filter"}
              </p>
              <p className="mt-1 max-w-xs text-xs leading-relaxed text-white/60">
                {invites.length === 0
                  ? "Click Generate Invite to configure a recipient, invite code, and expiration date."
                  : "Try switching filter tabs or clearing your search query."}
              </p>
              {invites.length === 0 && (
                <Button
                  variant="cmsPrimary"
                  size="sm"
                  className="mt-4"
                  onClick={() => setIsGenerateModalOpen(true)}
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Generate First Invite</span>
                </Button>
              )}
            </div>
          ) : (
            <ScrollArea
              maxHeightClass="max-h-[460px] xl:max-h-none"
              className="min-h-0 flex-1 space-y-2.5 pr-1"
            >
              {filteredInvites.map((inv) => {
                const plaintextCode = resolvePlaintextCode(inv);
                const visibleCode = plaintextCode ?? inv.codeDisplay;
                const isExpired = isInviteExpired(inv);

                // Single clean status pill per invite card
                const badgeVariant =
                  inv.status === "used"
                    ? "success"
                    : inv.status === "revoked" || isExpired
                      ? "danger"
                      : "info";
                const badgeText =
                  inv.status === "used"
                    ? "Used"
                    : inv.status === "revoked"
                      ? "Revoked"
                      : isExpired
                        ? "Expired"
                        : inv.firstOpenedAtIso
                          ? "Opened"
                          : "Active";

                const isSelectedInDock = qrPreview?.inviteId === inv.id;
                const overflowItems = buildRowOverflowItems(inv, plaintextCode, visibleCode);

                const maxUses = inv.maxUses === undefined ? 1 : inv.maxUses;
                const useCount = inv.useCount ?? (inv.status === "used" ? 1 : 0);
                const isMultiUse = maxUses === null || maxUses > 1;
                const usageTag = isMultiUse
                  ? maxUses === null
                    ? `∞ Shared · ${useCount} used`
                    : `Shared · ${useCount}/${maxUses}`
                  : null;

                return (
                  <div
                    key={inv.id}
                    className={`flex flex-col gap-2.5 rounded-2xl border px-3.5 py-3 transition-colors sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-4 ${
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
                          <span className="truncate font-display-condensed text-lg font-bold tracking-wider text-[#fbcfe8]">
                            {visibleCode}
                          </span>
                          <StatusBadge variant={badgeVariant} dot>
                            {badgeText}
                          </StatusBadge>
                          {usageTag && <StatusBadge variant="gold">{usageTag}</StatusBadge>}
                        </div>
                        <p className="truncate text-xs font-semibold text-white">
                          {inv.nicknameHint}
                          <span className="ml-2 font-mono-tech text-[11px] font-normal text-white/50">
                            ·{" "}
                            {inv.expiresAtIso
                              ? `Exp ${new Date(inv.expiresAtIso).toLocaleDateString("en-PH", {
                                  month: "short",
                                  day: "numeric",
                                  year: "numeric",
                                  timeZone: "Asia/Manila",
                                })}`
                              : "No expiry"}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="flex w-full shrink-0 items-center gap-1.5 sm:w-auto sm:justify-end">
                      {plaintextCode ? (
                        <>
                          <Button
                            variant="cmsPill"
                            size="sm"
                            className="flex-1 sm:flex-initial"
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
                                <span>Copy</span>
                              </>
                            )}
                          </Button>

                          <Button
                            variant={isSelectedInDock ? "cmsPrimary" : "cmsPill"}
                            size="sm"
                            className="flex-1 sm:flex-initial"
                            onClick={() => handleSelectQrPreview(inv, plaintextCode, true)}
                          >
                            <QrCode className="h-3.5 w-3.5" />
                            <span>QR</span>
                          </Button>
                        </>
                      ) : (
                        inv.status !== "used" && (
                          <Tooltip
                            content="Code is SHA-256 hashed in DB. Regenerate for a fresh link & QR."
                            className="flex-1 sm:flex-initial"
                          >
                            <Button
                              variant="cmsPill"
                              size="sm"
                              fullWidth
                              className="sm:w-auto"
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
                              <span>Regenerate</span>
                            </Button>
                          </Tooltip>
                        )
                      )}

                      {overflowItems.length > 0 && (
                        <DropdownMenu
                          align="right"
                          ariaLabel={`More actions for ${inv.nicknameHint}`}
                          menuWidthClass="w-48"
                          items={overflowItems}
                          trigger={(isOpen) => (
                            <span
                              className={`flex h-9 w-9 items-center justify-center rounded-full border transition-colors ${
                                isOpen
                                  ? "border-[#fbcfe8]/70 bg-white/15 text-[#fbcfe8]"
                                  : "border-white/15 bg-white/[0.06] text-white/80 hover:border-white/30 hover:bg-white/12 hover:text-white"
                              }`}
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </span>
                          )}
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </ScrollArea>
          )}
        </SculptedCard>

        {/* RIGHT 4 COLS: Compact, Non-Scrollable Branded QR Invite Pass Dock */}
        <aside className="@4xl:col-span-5 xl:col-span-4 xl:min-h-0">
          <SculptedCard
            variant="gold"
            padding="sm"
            className="flex h-full flex-col justify-between overflow-hidden text-center"
          >
            <SculptedCardHeader
              icon={QrCode}
              iconVariant="gold"
              title="Branded QR Invite Pass"
              subtitle="Print-ready pass card & quick share"
              tooltip="Select QR on any invite to preview and download its high-resolution branded pass card."
              className="mb-1.5 w-full"
            />

            {qrPreview ? (
              <div className="my-auto flex w-full flex-col items-center">
                <p className="max-w-full truncate font-mono-tech text-[10px] font-bold tracking-widest text-[#fbcfe8] uppercase">
                  {eventTitle}
                </p>
                <p className="mb-1.5 max-w-full truncate text-xs font-extrabold text-white">
                  {qrPreview.nicknameHint}
                </p>

                <div className="rounded-xl border-2 border-[#fbcfe8] bg-white p-2 shadow-xl">
                  <img
                    src={qrPreview.dataUrl}
                    alt={`QR Code for ${qrPreview.codeDisplay}`}
                    className="h-28 w-28 xl:h-32 xl:w-32"
                  />
                </div>

                <p className="mt-2 font-display-condensed text-lg font-bold tracking-widest text-[#fbcfe8]">
                  {qrPreview.codeDisplay}
                </p>
                <p className="mt-0.5 max-w-full truncate font-mono-tech text-[10px] text-white/60">
                  {qrPreview.url}
                </p>

                <div className="mt-2 grid w-full grid-cols-2 gap-1.5">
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
                    <Copy className="h-3.5 w-3.5 shrink-0 text-[#fbcfe8]" />
                    <span className="truncate">Copy Link</span>
                  </Button>
                  <Button
                    variant="cmsPill"
                    size="sm"
                    fullWidth
                    onClick={() =>
                      openMessageEditor({
                        nicknameHint: qrPreview.nicknameHint,
                        codeDisplay: qrPreview.codeDisplay,
                        url: qrPreview.url,
                      })
                    }
                  >
                    <MessageSquareText className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
                    <span className="truncate">Edit Msg</span>
                  </Button>
                </div>

                <Button
                  variant="cmsPrimary"
                  size="sm"
                  fullWidth
                  disabled={isDownloadingPass}
                  className="mt-1.5"
                  onClick={() => handleDownloadBrandedPass(qrPreview)}
                >
                  <Download className="h-3.5 w-3.5 shrink-0" />
                  <span>{isDownloadingPass ? "Rendering Card…" : "Download Pass PNG"}</span>
                </Button>
              </div>
            ) : (
              <div className="my-auto flex flex-col items-center justify-center py-6 text-center">
                <IconBadge icon={QrCode} variant="gold" size="lg" className="mb-3" />
                <p className="text-xs font-semibold text-white/85">No QR pass selected</p>
                <p className="mt-1 max-w-[220px] text-[11px] leading-relaxed text-white/60">
                  Generate an invite or select <strong className="text-white">QR</strong> on any
                  active row to preview and download its pass card.
                </p>
                <Button
                  variant="cmsPrimary"
                  size="sm"
                  className="mt-3.5"
                  onClick={() => setIsGenerateModalOpen(true)}
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Generate Invite</span>
                </Button>
              </div>
            )}
          </SculptedCard>
        </aside>
      </div>

      {/* Configurable Generate Invite Modal */}
      <GenerateInviteModal
        open={isGenerateModalOpen}
        onClose={() => setIsGenerateModalOpen(false)}
        eventId={eventId}
        eventTitle={eventTitle}
        getInviteUrl={getInviteUrl}
        onCreated={handleInviteCreated}
      />

      {/* Editable Invite Message Modal */}
      <Modal
        open={messageModalState !== null}
        onClose={() => setMessageModalState(null)}
        title="Customize & Copy Invite Message"
        subtitle={
          messageModalState
            ? `Personalize your chat invitation for ${messageModalState.nicknameHint} before copying.`
            : undefined
        }
        size="md"
        footer={
          messageModalState ? (
            <>
              <Button
                variant="cmsPill"
                size="sm"
                onClick={() => {
                  const resetMsg = buildShareableInviteMessage({
                    eventTitle,
                    nicknameHint: messageModalState.nicknameHint,
                    codeDisplay: messageModalState.codeDisplay,
                    url: messageModalState.url,
                    template: DEFAULT_INVITE_MESSAGE_TEMPLATE,
                  });
                  setMessageTemplate(DEFAULT_INVITE_MESSAGE_TEMPLATE);
                  try {
                    window.localStorage.removeItem(INVITE_MESSAGE_TEMPLATE_KEY);
                  } catch {
                    // Ignore storage errors
                  }
                  setMessageModalState((prev) =>
                    prev ? { ...prev, draftMessage: resetMsg, error: null } : null,
                  );
                  toast({ message: "Reset invitation message to default.", variant: "info" });
                }}
              >
                Reset
              </Button>
              <Button
                variant="cmsPill"
                size="sm"
                onClick={() => {
                  const parsed = adminInviteMessageSchema.safeParse(messageModalState.draftMessage);
                  if (!parsed.success) {
                    const msg =
                      parsed.error.issues[0]?.message ?? "Please enter a valid invitation message.";
                    setMessageModalState((prev) => (prev ? { ...prev, error: msg } : null));
                    return;
                  }
                  const templateFromDraft = parsed.data
                    .replaceAll(messageModalState.url, "{link}")
                    .replaceAll(messageModalState.codeDisplay, "{code}")
                    .replaceAll(
                      messageModalState.nicknameHint !== "Guest Invitee"
                        ? messageModalState.nicknameHint
                        : "there",
                      "{name}",
                    )
                    .replaceAll(eventTitle || "Spin the Wheel", "{event}");
                  setMessageTemplate(templateFromDraft);
                  try {
                    window.localStorage.setItem(INVITE_MESSAGE_TEMPLATE_KEY, templateFromDraft);
                  } catch {
                    // Ignore storage errors
                  }
                  void handleCopyText(
                    `modal-msg-save-${messageModalState.codeDisplay}`,
                    parsed.data,
                    "Saved as default template & copied message!",
                  );
                  setMessageModalState(null);
                }}
              >
                Save Default & Copy
              </Button>
              <Button
                variant="cmsPrimary"
                size="sm"
                onClick={() => {
                  const parsed = adminInviteMessageSchema.safeParse(messageModalState.draftMessage);
                  if (!parsed.success) {
                    const msg =
                      parsed.error.issues[0]?.message ?? "Please enter a valid invitation message.";
                    setMessageModalState((prev) => (prev ? { ...prev, error: msg } : null));
                    return;
                  }
                  void handleCopyText(
                    `modal-msg-copy-${messageModalState.codeDisplay}`,
                    parsed.data,
                    `Copied message for ${messageModalState.nicknameHint}.`,
                  );
                  setMessageModalState(null);
                }}
              >
                <Copy className="h-3.5 w-3.5" />
                <span>Copy Message</span>
              </Button>
            </>
          ) : null
        }
      >
        {messageModalState && (
          <div className="space-y-2.5">
            <textarea
              rows={7}
              maxLength={600}
              value={messageModalState.draftMessage}
              onChange={(e) =>
                setMessageModalState((prev) =>
                  prev ? { ...prev, draftMessage: e.target.value, error: null } : null,
                )
              }
              aria-label="Editable chat invitation message"
              aria-invalid={Boolean(messageModalState.error)}
              className={`custom-scroll-area w-full resize-none rounded-2xl border bg-black/40 p-3.5 text-xs leading-relaxed text-white placeholder:text-white/40 focus:outline-none focus:ring-2 ${
                messageModalState.error
                  ? "border-rose-400/70 focus:border-rose-400 focus:ring-rose-400/20"
                  : "border-white/15 focus:border-[#fbcfe8]/70 focus:ring-[#fbcfe8]/20"
              }`}
            />
            {messageModalState.error && (
              <p role="alert" className="text-xs font-semibold text-rose-300">
                {messageModalState.error}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 font-mono-tech text-[10px] text-white/55">
              <span>
                Tip: Click <strong className="text-white/80">Save Default &amp; Copy</strong> to
                reuse your wording automatically.
              </span>
              <span
                className={
                  messageModalState.draftMessage.trim().length < 5
                    ? "font-bold text-rose-300"
                    : "text-white/60"
                }
              >
                {messageModalState.draftMessage.length} / 600
              </span>
            </div>
          </div>
        )}
      </Modal>

      {/* Mobile QR Pass Modal (< xl) */}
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
                onClick={() => {
                  setIsQrModalOpen(false);
                  openMessageEditor({
                    nicknameHint: qrPreview.nicknameHint,
                    codeDisplay: qrPreview.codeDisplay,
                    url: qrPreview.url,
                  });
                }}
              >
                <MessageSquareText className="h-3.5 w-3.5 text-emerald-300" />
                <span>Edit & Copy Msg</span>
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
            <div className="rounded-2xl border-2 border-[#fbcfe8] bg-white p-3.5 shadow-xl">
              <img
                src={qrPreview.dataUrl}
                alt={`QR Pass for ${qrPreview.codeDisplay}`}
                className="h-48 w-48"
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
