"use client";

import { Button } from "@/components/ui/button";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { type DropdownOption, DropdownSelect } from "@/components/ui/dropdown";
import { FormField } from "@/components/ui/form-field";
import { IconBadge } from "@/components/ui/icon-badge";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { SculptedCard } from "@/components/ui/sculpted-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { type SegmentedTabItem, SegmentedTabs } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import {
  editAdminParticipantAction,
  updateAdminParticipantPayoutAction,
} from "@/features/admin/actions";
import type { AdminParticipantRecord, PayoutStatus } from "@/features/spin/server-store";
import { formatPesos } from "@/lib/format";
import { formatGcash, isValidGcash } from "@/lib/gcash";
import { adminPayoutRefSchema } from "@/lib/validation/admin";
import { personNameSchema } from "@/lib/validation/entry";
import {
  ArrowUpDown,
  Ban,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  Gift,
  Search,
  Send,
  UserCheck,
} from "lucide-react";
import { useCallback, useState } from "react";

interface ParticipantsPayoutPanelProps {
  participants: readonly AdminParticipantRecord[];
  eventTitle?: string;
  globalSearch?: string;
  onUpdated: () => Promise<void>;
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

type SortOption = "newest" | "highest_amount" | "pending_first";

const SORT_OPTIONS: readonly DropdownOption<SortOption>[] = [
  { value: "newest", label: "Sort: Newest Spins First" },
  { value: "highest_amount", label: "Sort: Highest Cash Amount" },
  { value: "pending_first", label: "Sort: Pending Payouts First" },
];

/**
 * Module 04 — Participants & Payouts Manager (`/admin`):
 * - Displays FULL unmasked GCash numbers (Admin-only, protected by RLS in Postgres)
 * - Supports both Cash (₱) and Object/Gift Item fulfillment tracking
 * - Uses unified reusable UI components (`<Button />`, `<Input />`, `<FormField />`, `<DropdownSelect />`, `<SegmentedTabs />`, `<Modal />`)
 */
export function ParticipantsPayoutPanel({
  participants,
  eventTitle = "event",
  globalSearch = "",
  onUpdated,
}: ParticipantsPayoutPanelProps) {
  const { toast } = useToast();
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | PayoutStatus>("all");
  const [sortBy, setSortBy] = useState<SortOption>("newest");
  const [refInputs, setRefInputs] = useState<Record<string, string>>({});
  const [refErrors, setRefErrors] = useState<Record<string, string>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [editingRecord, setEditingRecord] = useState<AdminParticipantRecord | null>(null);
  const [editName, setEditName] = useState("");
  const [editGcash, setEditGcash] = useState("");
  const [editError, setEditError] = useState<string | null>(null);
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  const [confirmPayoutAction, setConfirmPayoutAction] = useState<{
    spinId: string;
    displayName: string;
    rewardSummary: string;
    payoutRef: string;
    nextStatus: PayoutStatus;
  } | null>(null);
  const [isUpdatingPayout, setIsUpdatingPayout] = useState(false);
  const [isEditConfirmOpen, setIsEditConfirmOpen] = useState(false);

  const statusTabs: readonly SegmentedTabItem<"all" | PayoutStatus>[] = [
    { id: "all", label: "All", count: participants.length },
    {
      id: "pending",
      label: "Pending",
      count: participants.filter((p) => p.payoutStatus === "pending").length,
    },
    {
      id: "sent",
      label: "Sent",
      count: participants.filter((p) => p.payoutStatus === "sent").length,
    },
    {
      id: "void",
      label: "Void",
      count: participants.filter((p) => p.payoutStatus === "void").length,
    },
  ];

  const effectiveQuery = (searchQuery.trim() || globalSearch.trim()).toLowerCase();

  const filtered = participants
    .filter((p) => {
      if (statusFilter !== "all" && p.payoutStatus !== statusFilter) {
        return false;
      }
      if (!effectiveQuery) {
        return true;
      }
      return (
        p.displayName.toLowerCase().includes(effectiveQuery) ||
        p.gcashNumberFull.includes(effectiveQuery) ||
        p.inviteCode.toLowerCase().includes(effectiveQuery) ||
        p.prizeTierName.en.toLowerCase().includes(effectiveQuery) ||
        p.prizeLabel.en.toLowerCase().includes(effectiveQuery)
      );
    })
    .sort((a, b) => {
      if (sortBy === "highest_amount") {
        return b.amountPhp - a.amountPhp;
      }
      if (sortBy === "pending_first") {
        if (a.payoutStatus === "pending" && b.payoutStatus !== "pending") return -1;
        if (a.payoutStatus !== "pending" && b.payoutStatus === "pending") return 1;
      }
      return new Date(b.spunAtIso).getTime() - new Date(a.spunAtIso).getTime();
    });

  const handleCopyFullGcash = async (spinId: string, fullGcash: string) => {
    try {
      await navigator.clipboard.writeText(fullGcash);
      setCopiedId(spinId);
      window.setTimeout(() => setCopiedId(null), 1500);
      toast("GCash number copied to clipboard.");
    } catch {
      toast({ message: "Unable to access clipboard.", variant: "error" });
    }
  };

  const requestPayoutStatusChange = (part: AdminParticipantRecord, nextStatus: PayoutStatus) => {
    const rawRef = refInputs[part.spinId] ?? part.payoutRef;
    const parsedRef = adminPayoutRefSchema.safeParse(rawRef);
    if (!parsedRef.success) {
      const msg = parsedRef.error.issues[0]?.message ?? "Invalid reference format.";
      setRefErrors((prev) => ({ ...prev, [part.spinId]: msg }));
      toast({ message: msg, variant: "error" });
      return;
    }
    setRefErrors((prev) => {
      if (!prev[part.spinId]) return prev;
      const next = { ...prev };
      delete next[part.spinId];
      return next;
    });
    const rType = part.rewardType ?? "cash";
    setConfirmPayoutAction({
      spinId: part.spinId,
      displayName: part.displayName,
      rewardSummary: rType === "cash" ? formatPesos(part.amountPhp) : part.prizeLabel.en,
      payoutRef: parsedRef.data,
      nextStatus,
    });
  };

  const executeMarkStatus = useCallback(async () => {
    if (!confirmPayoutAction) return;
    setIsUpdatingPayout(true);
    const res = await updateAdminParticipantPayoutAction({
      spinId: confirmPayoutAction.spinId,
      payoutStatus: confirmPayoutAction.nextStatus,
      payoutRef: confirmPayoutAction.payoutRef,
    });
    setIsUpdatingPayout(false);
    const { displayName, nextStatus } = confirmPayoutAction;
    setConfirmPayoutAction(null);
    await onUpdated();
    if (res.ok) {
      toast(
        nextStatus === "sent"
          ? `Marked ${displayName}'s prize as Sent/Claimed.`
          : nextStatus === "pending"
            ? `Reverted ${displayName}'s payout to Pending.`
            : `Voided ${displayName}'s spin and payout.`,
      );
    } else {
      toast({ message: res.error, variant: "error" });
    }
  }, [confirmPayoutAction, onUpdated, toast]);

  const openEditModal = (record: AdminParticipantRecord) => {
    setEditingRecord(record);
    setEditName(record.displayName);
    setEditGcash(formatGcash(record.gcashNumberFull));
    setEditError(null);
    setIsEditConfirmOpen(false);
  };

  const requestSaveEditConfirm = () => {
    if (!editingRecord) return;
    const nameCheck = personNameSchema.safeParse(editName);
    if (!nameCheck.success) {
      setEditError("Please enter a valid participant name (2–50 letters).");
      return;
    }
    if (!isValidGcash(editGcash)) {
      setEditError("Please enter a valid 11-digit Philippine GCash number starting with 09.");
      return;
    }
    setEditError(null);
    setIsEditConfirmOpen(true);
  };

  const saveEdit = async () => {
    if (!editingRecord) {
      return;
    }
    setIsSavingEdit(true);
    setEditError(null);
    const res = await editAdminParticipantAction({
      spinId: editingRecord.spinId,
      displayName: editName,
      gcashNumberFull: editGcash,
    });
    setIsSavingEdit(false);
    setIsEditConfirmOpen(false);

    if (!res.ok) {
      setEditError(res.error);
      toast({ message: res.error, variant: "error" });
      return;
    }
    setEditingRecord(null);
    await onUpdated();
    toast("Participant details updated and logged.");
  };

  const handleExportCsv = () => {
    if (filtered.length === 0) {
      toast({ message: "No participant records to export.", variant: "info" });
      return;
    }
    const headers = [
      "Display Name",
      "GCash Number",
      "Guardian",
      "Reward Type",
      "Tier",
      "Prize Label",
      "Amount (PHP)",
      "Payout Status",
      "Reference #",
      "Spun At (UTC)",
    ];
    const rows = filtered.map((p) =>
      [
        p.displayName,
        p.gcashNumberFull,
        p.guardianName,
        p.rewardType ?? "cash",
        p.prizeTierName.en,
        p.prizeLabel.en,
        (p.rewardType ?? "cash") === "cash" ? p.amountPhp : 0,
        p.payoutStatus,
        p.payoutRef,
        p.spunAtIso,
      ]
        .map(escapeCsvCell)
        .join(","),
    );
    const csv = [headers.join(","), ...rows].join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const safeSlug = eventTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    const a = document.createElement("a");
    a.href = url;
    a.download = `payouts-${safeSlug || "event"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast(`Exported ${filtered.length} payout records to CSV.`);
  };

  return (
    <div className="@container space-y-4">
      {/* Top Filter, Search & Sort Control Bar (Container-Query Grid: Balanced on Mobile, Tablet & Desktop) */}
      <SculptedCard padding="sm">
        <div className="flex flex-col gap-3 @5xl:flex-row @5xl:items-center @5xl:justify-between">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between @5xl:contents">
            <div className="min-w-0 max-w-full">
              <SegmentedTabs
                items={statusTabs}
                activeId={statusFilter}
                onChange={setStatusFilter}
                ariaLabel="Filter participants by payout status"
              />
            </div>

            <Button
              variant="cmsPill"
              size="sm"
              className="w-full shrink-0 sm:w-auto @5xl:order-last"
              disabled={filtered.length === 0}
              onClick={handleExportCsv}
            >
              <Download className="h-3.5 w-3.5 text-emerald-300" />
              <span>Export CSV</span>
            </Button>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12 @5xl:flex @5xl:flex-1 @5xl:items-center @5xl:justify-end">
            <div className="min-w-0 sm:col-span-7 @5xl:w-64 @5xl:flex-initial">
              <Input
                type="search"
                shape="pill"
                icon={Search}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter name, GCash, or prize…"
                aria-label="Filter participants"
              />
            </div>

            <div className="min-w-0 sm:col-span-5 @5xl:w-56 @5xl:flex-initial">
              <DropdownSelect
                shape="pill"
                value={sortBy}
                options={SORT_OPTIONS}
                onChange={setSortBy}
                icon={ArrowUpDown}
                ariaLabel="Sort participants"
              />
            </div>
          </div>
        </div>
      </SculptedCard>

      {/* Responsive 1-col on mobile/tablet, 2-col on wide container */}
      {filtered.length === 0 ? (
        <SculptedCard padding="lg">
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/15 bg-black/20 px-6 py-12 text-center">
            <IconBadge icon={UserCheck} variant="gold" size="lg" className="mb-3" />
            <p className="text-sm font-bold text-white">
              {participants.length === 0
                ? "No winner payouts recorded yet"
                : "No participants match this filter"}
            </p>
            <p className="mt-1 max-w-sm text-xs leading-relaxed text-white/60">
              {participants.length === 0
                ? "Completed spins for this event will appear here with full GCash numbers and fulfillment tracking."
                : "Try switching payout status tabs or clearing your search filter."}
            </p>
          </div>
        </SculptedCard>
      ) : (
        <div className="grid grid-cols-1 gap-4 @5xl:grid-cols-2">
          {filtered.map((part) => {
            const rType = part.rewardType ?? "cash";
            const badgeVariant =
              part.payoutStatus === "sent"
                ? "success"
                : part.payoutStatus === "pending"
                  ? "warning"
                  : "danger";

            return (
              <SculptedCard key={part.spinId} padding="md">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  {/* Participant Identity + Full Unmasked GCash (Admin-Only) */}
                  <div className="flex min-w-0 items-start gap-3">
                    <IconBadge
                      icon={rType === "item" ? Gift : UserCheck}
                      variant={
                        part.payoutStatus === "sent"
                          ? "emerald"
                          : part.payoutStatus === "pending"
                            ? "amber"
                            : "rose"
                      }
                      size="md"
                    />

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-extrabold text-white">{part.displayName}</h3>
                        <StatusBadge variant="neutral">{part.inviteCode}</StatusBadge>
                        <StatusBadge variant={badgeVariant} dot>
                          {part.payoutStatus}
                        </StatusBadge>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-xs">
                        <span className="font-mono-tech font-bold text-[#fbcfe8]">
                          GCash: {formatGcash(part.gcashNumberFull)}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyFullGcash(part.spinId, part.gcashNumberFull)}
                          className="inline-flex cursor-pointer items-center gap-1 font-mono-tech text-[11px] font-bold text-white/75 hover:text-[#fbcfe8]"
                        >
                          {copiedId === part.spinId ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-400" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                        {part.guardianName && (
                          <span className="text-white/60">Guardian: {part.guardianName}</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Won Prize Badge (Cash vs Object vs No Prize) */}
                  <div className="text-right">
                    <p className="font-display-condensed text-2xl font-bold text-white sm:text-3xl">
                      {rType === "cash"
                        ? formatPesos(part.amountPhp)
                        : rType === "item"
                          ? part.prizeLabel.en
                          : part.prizeLabel.en}
                    </p>
                    <p className="font-mono-tech text-[11px] font-bold text-[#fbcfe8] uppercase">
                      {part.prizeTierName.en}
                    </p>
                  </div>
                </div>

                {/* Bottom Payout Action Bar */}
                <div className="mt-3.5 flex flex-col gap-2.5 border-t border-white/12 pt-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                  <div className="min-w-0 flex-1 sm:min-w-[180px] sm:max-w-xs">
                    <Input
                      inputSize="sm"
                      type="text"
                      maxLength={48}
                      hasError={Boolean(refErrors[part.spinId])}
                      value={refInputs[part.spinId] ?? part.payoutRef}
                      onChange={(e) => {
                        setRefInputs((prev) => ({ ...prev, [part.spinId]: e.target.value }));
                        if (refErrors[part.spinId]) {
                          setRefErrors((prev) => {
                            const next = { ...prev };
                            delete next[part.spinId];
                            return next;
                          });
                        }
                      }}
                      placeholder={
                        rType === "item"
                          ? "Delivery / Claim Note"
                          : "GCash Ref No. (e.g. GC-904812731)"
                      }
                      aria-label="Fulfillment reference note"
                      className="font-mono-tech"
                    />
                    {refErrors[part.spinId] && (
                      <p role="alert" className="mt-1 text-[11px] font-semibold text-rose-300">
                        {refErrors[part.spinId]}
                      </p>
                    )}
                  </div>

                  <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center sm:justify-end">
                    <Button
                      variant="cmsPill"
                      size="sm"
                      fullWidth
                      className="sm:w-auto"
                      onClick={() => openEditModal(part)}
                    >
                      <Edit3 className="h-3.5 w-3.5 shrink-0 text-[#fbcfe8]" />
                      <span>Edit</span>
                    </Button>

                    {part.payoutStatus !== "sent" && (
                      <Button
                        variant="cmsPrimary"
                        size="sm"
                        fullWidth
                        className="sm:w-auto"
                        onClick={() => requestPayoutStatusChange(part, "sent")}
                      >
                        <Send className="h-3.5 w-3.5 shrink-0" />
                        <span>{rType === "item" ? "Mark Claimed" : "Mark Sent"}</span>
                      </Button>
                    )}

                    {part.payoutStatus === "sent" && (
                      <Button
                        variant="cmsPill"
                        size="sm"
                        fullWidth
                        className="sm:w-auto"
                        onClick={() => requestPayoutStatusChange(part, "pending")}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        <span>Undo</span>
                      </Button>
                    )}

                    {part.payoutStatus !== "void" && (
                      <Button
                        variant="dangerPill"
                        size="sm"
                        fullWidth
                        className="col-span-2 sm:col-span-1 sm:w-auto"
                        onClick={() => requestPayoutStatusChange(part, "void")}
                      >
                        <Ban className="h-3.5 w-3.5 shrink-0" />
                        <span>Void</span>
                      </Button>
                    )}
                  </div>
                </div>
              </SculptedCard>
            );
          })}
        </div>
      )}

      {/* REUSABLE MODAL FOR EDITING PARTICIPANT DETAILS */}
      <Modal
        open={Boolean(editingRecord)}
        onClose={() => setEditingRecord(null)}
        title="Edit Participant Details"
        subtitle={
          editingRecord
            ? `Invite ${editingRecord.inviteCode} • ${editingRecord.prizeTierName.en}`
            : undefined
        }
        icon={Edit3}
        iconVariant="gold"
        footer={
          <div className="grid grid-cols-2 gap-2.5">
            <Button variant="cmsPill" size="md" fullWidth onClick={() => setEditingRecord(null)}>
              <span>Cancel</span>
            </Button>
            <Button
              variant="cmsPrimary"
              size="md"
              fullWidth
              loading={isSavingEdit}
              onClick={requestSaveEditConfirm}
            >
              {!isSavingEdit && <Check className="h-4 w-4 shrink-0" />}
              <span>{isSavingEdit ? "Saving" : "Save Changes"}</span>
            </Button>
          </div>
        }
      >
        <div className="space-y-3.5">
          <FormField htmlFor="modal-edit-name" label="Participant Full Name">
            <Input
              id="modal-edit-name"
              type="text"
              maxLength={50}
              value={editName}
              onChange={(e) => {
                setEditName(e.target.value);
                if (editError) setEditError(null);
              }}
              className="font-bold"
            />
          </FormField>

          <FormField
            htmlFor="modal-edit-gcash"
            label="Full GCash Number (11 digits)"
            error={editError}
            errorId="modal-edit-participant-error"
          >
            <Input
              id="modal-edit-gcash"
              type="tel"
              inputMode="numeric"
              maxLength={14}
              value={editGcash}
              hasError={Boolean(editError)}
              onChange={(e) => {
                setEditGcash(formatGcash(e.target.value));
                if (editError) setEditError(null);
              }}
              className="font-mono-tech font-bold text-[#fbcfe8]"
            />
          </FormField>
        </div>
      </Modal>

      {/* PAYOUT STATUS CONFIRMATION MODAL */}
      <ConfirmModal
        open={Boolean(confirmPayoutAction)}
        onCancel={() => setConfirmPayoutAction(null)}
        onConfirm={() => void executeMarkStatus()}
        title={
          confirmPayoutAction?.nextStatus === "sent"
            ? "Confirm Payout Fulfillment"
            : confirmPayoutAction?.nextStatus === "pending"
              ? "Revert Payout to Pending"
              : "Void Participant Spin & Payout"
        }
        description={
          confirmPayoutAction
            ? confirmPayoutAction.nextStatus === "sent"
              ? `Mark ${confirmPayoutAction.displayName}'s ${confirmPayoutAction.rewardSummary} prize as Sent/Claimed${confirmPayoutAction.payoutRef ? ` (Ref: ${confirmPayoutAction.payoutRef})` : ""}? This updates live analytics and writes an audit log entry.`
              : confirmPayoutAction.nextStatus === "pending"
                ? `Revert ${confirmPayoutAction.displayName}'s payout (${confirmPayoutAction.rewardSummary}) back to Pending?`
                : `Void ${confirmPayoutAction.displayName}'s spin and ${confirmPayoutAction.rewardSummary} payout? This marks the spin as invalidated in audit logs.`
            : undefined
        }
        icon={
          confirmPayoutAction?.nextStatus === "sent"
            ? Send
            : confirmPayoutAction?.nextStatus === "pending"
              ? CheckCircle2
              : Ban
        }
        tone={confirmPayoutAction?.nextStatus === "void" ? "danger" : "default"}
        confirmLabel={
          confirmPayoutAction?.nextStatus === "sent"
            ? "Confirm Sent"
            : confirmPayoutAction?.nextStatus === "pending"
              ? "Revert to Pending"
              : "Void Spin"
        }
        isLoading={isUpdatingPayout}
      />

      {/* PARTICIPANT DETAILS UPDATE CONFIRMATION MODAL */}
      <ConfirmModal
        open={isEditConfirmOpen}
        onCancel={() => setIsEditConfirmOpen(false)}
        onConfirm={() => void saveEdit()}
        title="Update Participant Details"
        description={
          editingRecord
            ? `Save updated name ("${editName.trim()}") and GCash (${formatGcash(editGcash)}) for invite ${editingRecord.inviteCode}? This change is recorded in the admin audit trail.`
            : undefined
        }
        icon={Edit3}
        confirmLabel="Update Details"
        isLoading={isSavingEdit}
      />
    </div>
  );
}
