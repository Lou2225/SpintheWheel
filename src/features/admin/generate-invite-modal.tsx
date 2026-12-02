"use client";

import { Button } from "@/components/ui/button";
import { DatePicker, type DatePickerPreset } from "@/components/ui/date-picker";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { createAdminInviteAction } from "@/features/admin/actions";
import type { InviteRecord } from "@/features/spin/server-store";
import { playUiTap } from "@/lib/audio/sound-effects";
import {
  formatInviteCode,
  generateInviteCode,
  normalizeInviteCode,
} from "@/lib/security/invite-code";
import {
  adminCreateInviteSchema,
  sanitizeIntegerInput,
  sanitizeInviteCodeInput,
} from "@/lib/validation/admin";
import {
  Infinity as InfinityIcon,
  KeyRound,
  Link2,
  Plus,
  Shuffle,
  User,
  Users,
} from "lucide-react";
import { type FormEvent, useEffect, useMemo, useState } from "react";

interface GenerateInviteModalProps {
  open: boolean;
  onClose: () => void;
  eventId?: string;
  eventTitle?: string;
  getInviteUrl: (code: string) => string;
  onCreated: (invite: InviteRecord) => Promise<void>;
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

/**
 * Configurable modal for generating a one-time invite link & QR pass.
 * Lets the organizer set recipient name, preview/customize or randomize the invite code,
 * and pick an expiration date before creating the hashed invite in Postgres.
 */
export function GenerateInviteModal({
  open,
  onClose,
  eventId,
  eventTitle,
  getInviteUrl,
  onCreated,
}: GenerateInviteModalProps) {
  const { toast } = useToast();
  const todayIso = useMemo(() => getTodayIsoDate(), []);

  const [nicknameHint, setNicknameHint] = useState("");
  const [codeDraft, setCodeDraft] = useState("");
  const [expiresDate, setExpiresDate] = useState<string>(() => getDefaultExpiryDate());
  const [inviteMode, setInviteMode] = useState<"one-time" | "multi-use">("one-time");
  const [isUnlimitedUses, setIsUnlimitedUses] = useState(false);
  const [maxUsesInput, setMaxUsesInput] = useState("20");
  const [codeError, setCodeError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  // Initialize a fresh high-entropy preview code whenever the modal opens
  useEffect(() => {
    if (open) {
      setNicknameHint("");
      setCodeDraft(generateInviteCode(10));
      setExpiresDate(getDefaultExpiryDate());
      setInviteMode("one-time");
      setIsUnlimitedUses(false);
      setMaxUsesInput("20");
      setCodeError(null);
    }
  }, [open]);

  const formattedPreviewCode = useMemo(() => {
    const clean = normalizeInviteCode(codeDraft);
    return clean ? formatInviteCode(clean) : "—";
  }, [codeDraft]);

  const previewUrl = useMemo(
    () => (formattedPreviewCode === "—" ? "" : getInviteUrl(formattedPreviewCode)),
    [formattedPreviewCode, getInviteUrl],
  );

  const handleShuffleCode = () => {
    playUiTap();
    setCodeDraft(generateInviteCode(10));
    setCodeError(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = adminCreateInviteSchema.safeParse({
      nicknameHint,
      customCode: codeDraft,
      expiresDate,
    });
    if (!parsed.success) {
      setCodeError(parsed.error.issues[0]?.message ?? "Please check the invite details.");
      return;
    }
    const normalized = normalizeInviteCode(codeDraft);

    let resolvedMaxUses: number | null = 1;
    if (inviteMode === "multi-use") {
      if (isUnlimitedUses) {
        resolvedMaxUses = null;
      } else {
        const parsedCap = Number.parseInt(maxUsesInput, 10);
        if (!Number.isFinite(parsedCap) || parsedCap < 2 || parsedCap > 10000) {
          setCodeError(
            "For a multi-use link, set max spins between 2 and 10,000 (or choose Unlimited).",
          );
          return;
        }
        resolvedMaxUses = parsedCap;
      }
    }

    setCodeError(null);
    setIsCreating(true);
    const expiresAtIso = expiresDate
      ? new Date(`${expiresDate}T23:59:59+08:00`).toISOString()
      : null;

    const res = await createAdminInviteAction({
      nicknameHint:
        nicknameHint.trim() || (inviteMode === "multi-use" ? "Shared Group Link" : "Guest Invitee"),
      expiresAtIso,
      customCode: formatInviteCode(normalized),
      eventId: eventId || undefined,
      maxUses: resolvedMaxUses,
    });
    setIsCreating(false);

    if (!res.ok) {
      setCodeError(res.error);
      toast({ message: res.error, variant: "error" });
      return;
    }

    onClose();
    await onCreated(res.data);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Generate Invite Link"
      subtitle={
        eventTitle
          ? `Creating a one-time invite pass for ${eventTitle}.`
          : "Configure recipient details, code, and expiration before creating this one-time pass."
      }
      size="md"
      footer={
        <div className="grid w-full grid-cols-2 gap-2.5">
          <Button variant="cmsPill" size="sm" fullWidth onClick={onClose} disabled={isCreating}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="generate-invite-form"
            variant="cmsPrimary"
            size="sm"
            fullWidth
            loading={isCreating}
          >
            {!isCreating && <Plus className="h-3.5 w-3.5 shrink-0" />}
            <span>{isCreating ? "Creating" : "Create Invite Link"}</span>
          </Button>
        </div>
      }
    >
      <form id="generate-invite-form" onSubmit={handleSubmit} noValidate className="space-y-4">
        {/* Invite Link Type: One-Time vs Shared Multi-Use */}
        <div className="space-y-2">
          <p className="text-[11px] font-bold tracking-wider text-white/75 uppercase">
            Link Usage Type
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                playUiTap();
                setInviteMode("one-time");
                setCodeError(null);
              }}
              className={`flex items-center gap-2.5 rounded-2xl border px-3 py-2.5 text-left transition-all ${
                inviteMode === "one-time"
                  ? "border-[#fbcfe8]/70 bg-[#fbcfe8]/14 text-white"
                  : "border-white/15 bg-black/30 text-white/70 hover:border-white/30"
              }`}
            >
              <User className="h-4 w-4 shrink-0 text-[#fbcfe8]" />
              <div className="min-w-0">
                <p className="text-xs font-bold">One-Time</p>
                <p className="text-[10px] text-white/60">1 guest, 1 spin</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                playUiTap();
                setInviteMode("multi-use");
                setCodeError(null);
              }}
              className={`flex items-center gap-2.5 rounded-2xl border px-3 py-2.5 text-left transition-all ${
                inviteMode === "multi-use"
                  ? "border-[#fbcfe8]/70 bg-[#fbcfe8]/14 text-white"
                  : "border-white/15 bg-black/30 text-white/70 hover:border-white/30"
              }`}
            >
              <Users className="h-4 w-4 shrink-0 text-emerald-300" />
              <div className="min-w-0">
                <p className="text-xs font-bold">Multi-Use Group</p>
                <p className="text-[10px] text-white/60">1 spin per GCash</p>
              </div>
            </button>
          </div>

          {inviteMode === "multi-use" && (
            <div className="rounded-2xl border border-emerald-400/25 bg-emerald-950/20 p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-emerald-200">Max Spins Allowed</span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {[10, 25, 50].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        playUiTap();
                        setIsUnlimitedUses(false);
                        setMaxUsesInput(String(preset));
                        setCodeError(null);
                      }}
                      className={`rounded-full border px-2.5 py-0.5 font-mono-tech text-[10px] font-bold transition ${
                        !isUnlimitedUses && maxUsesInput === String(preset)
                          ? "border-[#fbcfe8]/70 bg-[#fbcfe8]/20 text-white"
                          : "border-white/15 bg-black/35 text-white/70 hover:border-white/30"
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      playUiTap();
                      setIsUnlimitedUses(true);
                      setCodeError(null);
                    }}
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono-tech text-[10px] font-bold transition ${
                      isUnlimitedUses
                        ? "border-emerald-300/70 bg-emerald-400/20 text-emerald-100"
                        : "border-white/15 bg-black/35 text-white/70 hover:border-white/30"
                    }`}
                  >
                    <InfinityIcon className="h-3 w-3" />
                    <span>Unlimited</span>
                  </button>
                </div>
              </div>

              {!isUnlimitedUses && (
                <Input
                  id="modal-invite-max-uses"
                  type="text"
                  inputMode="numeric"
                  value={maxUsesInput}
                  onChange={(e) => {
                    setMaxUsesInput(sanitizeIntegerInput(e.target.value, 5));
                    if (codeError) setCodeError(null);
                  }}
                  placeholder="e.g. 20"
                  className="font-mono-tech font-bold"
                />
              )}

              <p className="text-[10px] leading-relaxed text-white/65">
                Safe for group chats: every GCash number is still strictly limited to{" "}
                <strong className="text-white/90">1 spin per event</strong>, and payouts cannot
                exceed your event budget cap or prize stock.
              </p>
            </div>
          )}
        </div>

        <FormField
          htmlFor="modal-invite-recipient"
          label={inviteMode === "multi-use" ? "Group / Campaign Label" : "Recipient / Nickname"}
          tooltip={
            inviteMode === "multi-use"
              ? "Label shown in Admin (e.g. Family Group Chat). Guests will type their own full name."
              : "Optional — helps you identify who this pass was sent to."
          }
        >
          <Input
            id="modal-invite-recipient"
            type="text"
            maxLength={50}
            icon={inviteMode === "multi-use" ? Users : User}
            value={nicknameHint}
            onChange={(e) => setNicknameHint(e.target.value)}
            placeholder={
              inviteMode === "multi-use"
                ? "e.g. Pasko Family Group Chat"
                : "e.g. Pia Santos (defaults to Guest Invitee)"
            }
          />
        </FormField>

        <FormField
          htmlFor="modal-invite-code"
          label="Invite Code"
          error={codeError}
          errorId="modal-invite-code-err"
          tooltip="Auto-generated 50-bit code (editable 6–12 alphanumeric chars). Stored SHA-256 hashed."
        >
          <div className="flex items-center gap-2">
            <Input
              id="modal-invite-code"
              type="text"
              maxLength={13}
              icon={KeyRound}
              value={codeDraft}
              hasError={Boolean(codeError)}
              onChange={(e) => {
                setCodeDraft(sanitizeInviteCodeInput(e.target.value));
                if (codeError) setCodeError(null);
              }}
              placeholder="XXXXX-XXXXX"
              aria-invalid={Boolean(codeError)}
              aria-describedby={codeError ? "modal-invite-code-err" : undefined}
              className="font-mono-tech font-bold tracking-wider uppercase"
            />
            <Button
              type="button"
              variant="cmsPill"
              size="md"
              onClick={handleShuffleCode}
              aria-label="Generate random invite code"
              className="shrink-0"
            >
              <Shuffle className="h-3.5 w-3.5 text-[#fbcfe8]" />
              <span>Shuffle</span>
            </Button>
          </div>
        </FormField>

        <FormField
          htmlFor="modal-invite-expiry"
          label="Expiration Date"
          tooltip="Enforced server-side on load and during spin (Asia/Manila)."
        >
          <DatePicker
            value={expiresDate}
            onChange={setExpiresDate}
            minDate={todayIso}
            placeholder="No expiry"
            ariaLabel="Invite expiration date"
            presets={EXPIRY_PRESETS}
          />
        </FormField>

        {/* Live Link Preview */}
        <div className="rounded-2xl border border-white/15 bg-black/35 px-3.5 py-3">
          <div className="flex items-center gap-1.5 text-[10px] font-bold tracking-widest text-[#fbcfe8] uppercase">
            <Link2 className="h-3 w-3" />
            <span>Link Preview</span>
          </div>
          <p className="mt-1 truncate font-mono-tech text-xs text-white/85">
            {previewUrl || "Enter a valid invite code above"}
          </p>
        </div>
      </form>
    </Modal>
  );
}
