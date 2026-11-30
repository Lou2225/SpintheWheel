"use client";

import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useToast } from "@/components/ui/toast";
import {
  buildShareableInviteMessage,
  createBrandedQrPassPng,
} from "@/features/admin/qr-pass-canvas";
import type { InviteRecord } from "@/features/spin/server-store";
import { Check, Copy, Download, MessageSquareText, Sparkles } from "lucide-react";
import { useState } from "react";

interface InviteBatchModalProps {
  open: boolean;
  onClose: () => void;
  invites: readonly InviteRecord[];
  eventTitle: string;
  getInviteUrl: (code: string) => string;
}

/**
 * Displays freshly generated bulk invites while their plaintext codes are available
 * for one-click copy, chat-message export, or individual branded QR pass downloads.
 */
export function InviteBatchModal({
  open,
  onClose,
  invites,
  eventTitle,
  getInviteUrl,
}: InviteBatchModalProps) {
  const { toast } = useToast();
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const handleCopyAllLinks = async () => {
    const text = invites
      .map((inv) => `${inv.nicknameHint}: ${getInviteUrl(inv.codeDisplay)} (${inv.codeDisplay})`)
      .join("\n");
    try {
      await navigator.clipboard.writeText(text);
      toast(`Copied ${invites.length} invite links to clipboard.`);
    } catch {
      toast({ message: "Unable to access clipboard.", variant: "error" });
    }
  };

  const handleCopyAllMessages = async () => {
    const text = invites
      .map((inv) =>
        buildShareableInviteMessage({
          eventTitle,
          nicknameHint: inv.nicknameHint,
          codeDisplay: inv.codeDisplay,
          url: getInviteUrl(inv.codeDisplay),
        }),
      )
      .join("\n\n---\n\n");
    try {
      await navigator.clipboard.writeText(text);
      toast(`Copied ${invites.length} ready-to-send chat invitations.`);
    } catch {
      toast({ message: "Unable to access clipboard.", variant: "error" });
    }
  };

  const handleCopyOne = async (inv: InviteRecord) => {
    try {
      await navigator.clipboard.writeText(getInviteUrl(inv.codeDisplay));
      setCopiedId(inv.id);
      window.setTimeout(() => setCopiedId(null), 1600);
      toast(`Copied link for ${inv.nicknameHint}.`);
    } catch {
      toast({ message: "Unable to access clipboard.", variant: "error" });
    }
  };

  const handleDownloadOne = async (inv: InviteRecord) => {
    setDownloadingId(inv.id);
    try {
      const pngUrl = await createBrandedQrPassPng({
        eventTitle,
        nicknameHint: inv.nicknameHint,
        codeDisplay: inv.codeDisplay,
        url: getInviteUrl(inv.codeDisplay),
        expiresAtIso: inv.expiresAtIso,
      });
      const a = document.createElement("a");
      a.download = `invite-pass-${inv.codeDisplay}.png`;
      a.href = pngUrl;
      a.click();
      toast(`Downloaded branded QR pass for ${inv.nicknameHint}.`);
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`${invites.length} Invite Passes Generated`}
      subtitle="Codes are stored SHA-256 hashed in Supabase. Copy or download them now while visible in this session."
      size="lg"
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="cmsPrimary" size="sm" onClick={handleCopyAllLinks}>
              <Copy className="h-3.5 w-3.5" />
              <span>Copy All Links</span>
            </Button>
            <Button variant="cmsPill" size="sm" onClick={handleCopyAllMessages}>
              <MessageSquareText className="h-3.5 w-3.5 text-[#fbcfe8]" />
              <span>Copy All Messages</span>
            </Button>
          </div>
          <Button variant="cmsPill" size="sm" onClick={onClose}>
            Done
          </Button>
        </div>
      }
    >
      <div className="mb-3 flex items-center gap-2 rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-3 py-2 text-[11px] text-emerald-100">
        <Sparkles className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
        <span>
          Each guest has a unique 50-bit high-entropy one-time link valid for a single spin.
        </span>
      </div>

      <ScrollArea maxHeightClass="max-h-[340px]" className="space-y-2 pr-1">
        {invites.map((inv) => (
          <div
            key={inv.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/15 bg-black/35 px-3.5 py-2.5"
          >
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-white">{inv.nicknameHint}</p>
              <p className="font-mono-tech text-[11px] font-bold tracking-wider text-[#fbcfe8]">
                {inv.codeDisplay}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <Button variant="cmsPill" size="sm" onClick={() => handleCopyOne(inv)}>
                {copiedId === inv.id ? (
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
              <Button
                variant="cmsPill"
                size="sm"
                disabled={downloadingId === inv.id}
                onClick={() => handleDownloadOne(inv)}
              >
                <Download className="h-3.5 w-3.5 text-sky-300" />
                <span>{downloadingId === inv.id ? "…" : "Pass PNG"}</span>
              </Button>
            </div>
          </div>
        ))}
      </ScrollArea>
    </Modal>
  );
}
