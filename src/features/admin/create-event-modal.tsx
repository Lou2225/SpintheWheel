"use client";

import { Button } from "@/components/ui/button";
import { DatePicker, type DatePickerPreset } from "@/components/ui/date-picker";
import { type DropdownOption, DropdownSelect } from "@/components/ui/dropdown";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { SwitchRow } from "@/components/ui/switch";
import { useToast } from "@/components/ui/toast";
import { createAdminEventAction } from "@/features/admin/actions";
import type { DynamicEventConfig } from "@/features/spin/server-store";
import { adminEventFormSchema, sanitizeIntegerInput } from "@/lib/validation/admin";
import { BUILT_IN_SCENERY_PRESETS, type BuiltInSceneryId } from "@/themes";
import { Plus } from "lucide-react";
import { type FormEvent, useEffect, useMemo, useState } from "react";

interface CreateEventModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (created: DynamicEventConfig) => Promise<void>;
}

const STATUS_OPTIONS: readonly DropdownOption<DynamicEventConfig["status"]>[] = [
  {
    value: "draft",
    label: "DRAFT — Setup Mode",
    description: "Configure prizes and invites before launching",
    badgeColor: "#38BDF8",
  },
  {
    value: "live",
    label: "LIVE — Accepting Spins",
    description: "Guests with valid invite links can spin",
    badgeColor: "#10B981",
  },
  {
    value: "paused",
    label: "PAUSED — Spins Halted",
    description: "Temporarily pause spins",
    badgeColor: "#F59E0B",
  },
];

const SCENERY_OPTIONS: readonly DropdownOption<BuiltInSceneryId>[] = BUILT_IN_SCENERY_PRESETS.map(
  (preset) => ({
    value: preset.id,
    label: preset.displayName,
    description: preset.scenery.architectureLabel,
    badgeColor: preset.scenery.spotlightHex,
  }),
);

const END_DATE_PRESETS: readonly DatePickerPreset[] = [
  { label: "+7d", offsetDays: 7 },
  { label: "+30d", offsetDays: 30 },
  { label: "No end date", offsetDays: null },
];

function getTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

/**
 * Modal for creating a brand-new Prize Wheel event with its own budget cap,
 * prize pool, invite links, and history record. All text inputs use empty placeholders.
 */
export function CreateEventModal({ open, onClose, onCreated }: CreateEventModalProps) {
  const { toast } = useToast();
  const todayIso = useMemo(() => getTodayIso(), []);

  const [titleEn, setTitleEn] = useState("");
  const [titleFil, setTitleFil] = useState("");
  const [subtitleEn, setSubtitleEn] = useState("");
  const [wallTitleEn, setWallTitleEn] = useState("");
  const [budgetCapInput, setBudgetCapInput] = useState("");
  const [status, setStatus] = useState<DynamicEventConfig["status"]>("draft");
  const [themePreset, setThemePreset] = useState<BuiltInSceneryId>("studio-default");
  const [endsDate, setEndsDate] = useState("");
  const [showAmounts, setShowAmounts] = useState(true);
  const [showGuardianField, setShowGuardianField] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  useEffect(() => {
    if (open) {
      setTitleEn("");
      setTitleFil("");
      setSubtitleEn("");
      setWallTitleEn("");
      setBudgetCapInput("");
      setStatus("draft");
      setThemePreset("studio-default");
      setEndsDate("");
      setShowAmounts(true);
      setShowGuardianField(true);
      setErrorMsg(null);
    }
  }, [open]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const budgetCapPhp = budgetCapInput ? Number.parseInt(budgetCapInput, 10) || 0 : 0;
    const parsed = adminEventFormSchema.safeParse({
      status,
      budgetCapPhp,
      titleEn,
      titleFil,
      wallTitleEn,
      subtitleEn,
      endsDate,
    });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? "Please check the event details.");
      return;
    }

    setErrorMsg(null);
    setIsCreating(true);
    const endsAtIso = endsDate ? new Date(`${endsDate}T23:59:59+08:00`).toISOString() : "";

    const res = await createAdminEventAction({
      status,
      themePreset,
      budgetCapPhp,
      endsAtIso,
      content: {
        title: { en: titleEn.trim(), fil: titleFil.trim() || titleEn.trim() },
        subtitle: {
          en: subtitleEn.trim(),
          fil: subtitleEn.trim(),
        },
        wallTitle: {
          en: wallTitleEn.trim() || "Winners Board",
          fil: wallTitleEn.trim() || "Winners Board",
        },
        resultHeadline: { en: "Congratulations!", fil: "Binabati ka namin!" },
      },
      settings: {
        showAmounts,
        soundsEnabled: true,
        showGuardianField,
      },
    });
    setIsCreating(false);

    if (!res.ok) {
      setErrorMsg(res.error);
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
      title="Create New Event"
      subtitle="Each event has its own budget cap, prize wheel segments, invite links, and winners history."
      size="lg"
      footer={
        <div className="grid w-full grid-cols-2 gap-2.5">
          <Button variant="cmsPill" size="sm" fullWidth onClick={onClose} disabled={isCreating}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="create-event-form"
            variant="cmsPrimary"
            size="sm"
            fullWidth
            loading={isCreating}
          >
            {!isCreating && <Plus className="h-3.5 w-3.5 shrink-0" />}
            <span>{isCreating ? "Creating" : "Create Event"}</span>
          </Button>
        </div>
      }
    >
      <form id="create-event-form" onSubmit={handleSubmit} noValidate className="space-y-3.5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <FormField
            htmlFor="new-event-title-en"
            label="Event Title (English)"
            error={errorMsg}
            errorId="new-event-title-err"
          >
            <Input
              id="new-event-title-en"
              type="text"
              value={titleEn}
              hasError={Boolean(errorMsg)}
              onChange={(e) => {
                setTitleEn(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              placeholder="e.g. Pasko 2026 Aguinaldo Wheel"
              aria-invalid={Boolean(errorMsg)}
              aria-describedby={errorMsg ? "new-event-title-err" : undefined}
            />
          </FormField>

          <FormField htmlFor="new-event-title-fil" label="Event Title (Filipino)">
            <Input
              id="new-event-title-fil"
              type="text"
              value={titleFil}
              onChange={(e) => setTitleFil(e.target.value)}
              placeholder="Optional Filipino title"
            />
          </FormField>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <FormField htmlFor="new-event-status" label="Initial Status">
            <DropdownSelect
              id="new-event-status"
              value={status}
              options={STATUS_OPTIONS}
              onChange={setStatus}
              ariaLabel="Initial event status"
            />
          </FormField>

          <FormField
            htmlFor="new-event-budget"
            label="Budget Cap (PHP)"
            tooltip="Target maximum cash prize pool for this event."
          >
            <Input
              id="new-event-budget"
              type="text"
              inputMode="numeric"
              prefixNode="₱"
              value={budgetCapInput}
              onChange={(e) => setBudgetCapInput(sanitizeIntegerInput(e.target.value, 8))}
              placeholder="e.g. 5000"
              className="font-mono-tech font-bold text-[#fbcfe8]"
            />
          </FormField>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <FormField htmlFor="new-event-wall" label="Winners Board Title">
            <Input
              id="new-event-wall"
              type="text"
              value={wallTitleEn}
              onChange={(e) => setWallTitleEn(e.target.value)}
              placeholder="e.g. Wall of Blessings"
            />
          </FormField>

          <FormField htmlFor="new-event-ends" label="Event End Date">
            <DatePicker
              value={endsDate}
              onChange={setEndsDate}
              minDate={todayIso}
              placeholder="No end date"
              ariaLabel="Event end date"
              presets={END_DATE_PRESETS}
            />
          </FormField>
        </div>

        <FormField
          htmlFor="new-event-scenery"
          label="Guest Stage 3D Scenery"
          tooltip="Select the 3D architectural diorama around the floating prize wheel."
        >
          <DropdownSelect
            id="new-event-scenery"
            value={themePreset}
            options={SCENERY_OPTIONS}
            onChange={setThemePreset}
            ariaLabel="Guest stage 3D scenery"
          />
        </FormField>

        <FormField htmlFor="new-event-subtitle" label="Registration Subtitle">
          <Input
            id="new-event-subtitle"
            type="text"
            value={subtitleEn}
            onChange={(e) => setSubtitleEn(e.target.value)}
            placeholder="e.g. Enter your details below to spin the 3D prize wheel."
          />
        </FormField>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <SwitchRow
            checked={showAmounts}
            onChange={setShowAmounts}
            title="Show ₱ on Wall"
            description="Display cash prize amounts publicly"
          />
          <SwitchRow
            checked={showGuardianField}
            onChange={setShowGuardianField}
            title="Guardian Field"
            description="Optional guardian name input"
          />
        </div>
      </form>
    </Modal>
  );
}
