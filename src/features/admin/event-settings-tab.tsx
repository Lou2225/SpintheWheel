"use client";

import { Button } from "@/components/ui/button";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { DatePicker, type DatePickerPreset } from "@/components/ui/date-picker";
import { type DropdownOption, DropdownSelect } from "@/components/ui/dropdown";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { SculptedCard, SculptedCardHeader } from "@/components/ui/sculpted-card";
import { SwitchRow } from "@/components/ui/switch";
import { useToast } from "@/components/ui/toast";
import { Tooltip } from "@/components/ui/tooltip";
import { deleteAdminEventAction, updateAdminEventConfigAction } from "@/features/admin/actions";
import { SceneryPicker } from "@/features/admin/scenery-picker";
import type { DynamicEventConfig } from "@/features/spin/server-store";
import { useStageDirector } from "@/features/spin/stage-director-context";
import { adminEventFormSchema, sanitizeIntegerInput } from "@/lib/validation/admin";
import type { BuiltInSceneryId } from "@/themes";
import { RotateCcw, Save, Sliders, Trash2 } from "lucide-react";
import { useCallback, useState } from "react";

interface EventSettingsTabProps {
  event: DynamicEventConfig;
  onDeleted?: () => Promise<void>;
  onUpdated: () => Promise<void>;
}

const EVENT_STATUS_OPTIONS: readonly DropdownOption<DynamicEventConfig["status"]>[] = [
  {
    value: "live",
    label: "LIVE — Accepting Spins",
    description: "Guests with valid invite links can register and spin",
    badgeColor: "#10B981",
  },
  {
    value: "paused",
    label: "PAUSED — Spins Halted",
    description: "Registration and spins are temporarily paused",
    badgeColor: "#F59E0B",
  },
  {
    value: "draft",
    label: "DRAFT — Pre-Launch",
    description: "Organizer configuration mode",
    badgeColor: "#38BDF8",
  },
  {
    value: "ended",
    label: "ENDED — Concluded",
    description: "Read-only Winners Board remains accessible",
    badgeColor: "#F43F5E",
  },
];

const END_DATE_PRESETS: readonly DatePickerPreset[] = [
  { label: "+7d", offsetDays: 7 },
  { label: "+30d", offsetDays: 30 },
  { label: "No end date", offsetDays: null },
];

function isoToCalendarDate(iso: string | undefined | null): string {
  if (!iso) return "";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return "";
  const y = parsed.getFullYear();
  const m = String(parsed.getMonth() + 1).padStart(2, "0");
  const d = String(parsed.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Event Workspace Tab 4 — Dedicated Event Settings:
 * Manages lifecycle status, per-event budget cap, end date, localized EN/FIL copy,
 * and public wall visibility toggles with clean empty placeholders.
 */
export function EventSettingsTab({ event, onDeleted, onUpdated }: EventSettingsTabProps) {
  const { refreshPublicEventState } = useStageDirector();
  const { toast } = useToast();

  const [titleEn, setTitleEn] = useState(event.content.title.en);
  const [titleFil, setTitleFil] = useState(event.content.title.fil);
  const [subtitleEn, setSubtitleEn] = useState(event.content.subtitle.en);
  const [wallTitleEn, setWallTitleEn] = useState(event.content.wallTitle.en);
  const [status, setStatus] = useState<DynamicEventConfig["status"]>(event.status);
  const [themePreset, setThemePreset] = useState<BuiltInSceneryId>(event.themePreset);
  const [budgetCapInput, setBudgetCapInput] = useState(
    event.budgetCapPhp > 0 ? String(event.budgetCapPhp) : "",
  );
  const [endsDate, setEndsDate] = useState(() => isoToCalendarDate(event.endsAtIso));
  const [showAmounts, setShowAmounts] = useState(event.settings.showAmounts);
  const [showGuardianField, setShowGuardianField] = useState(event.settings.showGuardianField);
  const [soundsEnabled, setSoundsEnabled] = useState(event.settings.soundsEnabled);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [confirmAction, setConfirmAction] = useState<"save" | "discard" | "delete" | null>(null);

  const handleDeleteEvent = async () => {
    if (!event.id) return;
    setIsDeleting(true);
    try {
      const res = await deleteAdminEventAction(event.id);
      setConfirmAction(null);
      if (res.ok) {
        toast(`Deleted event "${event.content.title.en || event.slug}".`);
        if (onDeleted) {
          await onDeleted();
        } else {
          await onUpdated();
        }
      } else {
        toast({ message: res.error, variant: "error" });
      }
    } finally {
      setIsDeleting(false);
    }
  };

  const budgetCapPhp = budgetCapInput ? Number.parseInt(budgetCapInput, 10) || 0 : 0;

  const hasChanges =
    event.id === "" ||
    status !== event.status ||
    themePreset !== event.themePreset ||
    budgetCapPhp !== event.budgetCapPhp ||
    endsDate !== isoToCalendarDate(event.endsAtIso) ||
    titleEn !== event.content.title.en ||
    titleFil !== event.content.title.fil ||
    subtitleEn !== event.content.subtitle.en ||
    wallTitleEn !== event.content.wallTitle.en ||
    showAmounts !== event.settings.showAmounts ||
    showGuardianField !== event.settings.showGuardianField ||
    soundsEnabled !== event.settings.soundsEnabled;

  const validateBeforeSave = (): boolean => {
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
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "titleEn");
        if (!nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      toast({
        message: parsed.error.issues[0]?.message ?? "Please fix the highlighted fields.",
        variant: "error",
      });
      return false;
    }
    setFieldErrors({});
    return true;
  };

  const handleSave = useCallback(async () => {
    setIsSaving(true);
    setConfirmAction(null);
    try {
      const endsAtIso = endsDate ? new Date(`${endsDate}T23:59:59+08:00`).toISOString() : "";
      const res = await updateAdminEventConfigAction(
        {
          status,
          themePreset,
          budgetCapPhp: Number(budgetCapPhp) || 0,
          endsAtIso,
          content: {
            title: {
              en: titleEn.trim() || "Untitled Event",
              fil: titleFil.trim() || titleEn.trim() || "Untitled Event",
            },
            subtitle: {
              en: subtitleEn.trim(),
              fil: event.content.subtitle.fil || subtitleEn.trim(),
            },
            wallTitle: {
              en: wallTitleEn.trim() || "Winners Board",
              fil: wallTitleEn.trim() || "Winners Board",
            },
            resultHeadline: event.content.resultHeadline,
          },
          settings: {
            ...event.settings,
            showAmounts,
            showGuardianField,
            soundsEnabled,
          },
        },
        event.id || undefined,
      );

      if (res.ok) {
        await Promise.all([refreshPublicEventState(), onUpdated()]);
        toast("Event settings saved and synced.");
      } else {
        toast({ message: res.error, variant: "error" });
      }
    } catch {
      toast({
        message: "Network error while saving settings. Please try again.",
        variant: "error",
      });
    } finally {
      setIsSaving(false);
    }
  }, [
    status,
    themePreset,
    budgetCapPhp,
    endsDate,
    titleEn,
    titleFil,
    subtitleEn,
    wallTitleEn,
    showAmounts,
    showGuardianField,
    soundsEnabled,
    event,
    refreshPublicEventState,
    onUpdated,
    toast,
  ]);

  const handleDiscard = useCallback(() => {
    setTitleEn(event.content.title.en);
    setTitleFil(event.content.title.fil);
    setSubtitleEn(event.content.subtitle.en);
    setWallTitleEn(event.content.wallTitle.en);
    setStatus(event.status);
    setThemePreset(event.themePreset);
    setBudgetCapInput(event.budgetCapPhp > 0 ? String(event.budgetCapPhp) : "");
    setEndsDate(isoToCalendarDate(event.endsAtIso));
    setShowAmounts(event.settings.showAmounts);
    setShowGuardianField(event.settings.showGuardianField);
    setSoundsEnabled(event.settings.soundsEnabled);
    setFieldErrors({});
    setConfirmAction(null);
    toast({ message: "Unsaved event settings discarded.", variant: "info" });
  }, [event, toast]);

  return (
    <div className="@container w-full">
      <SculptedCard>
        <SculptedCardHeader
          icon={Sliders}
          iconVariant="gold"
          title="Event Settings & Configuration"
          subtitle="Lifecycle status, budget cap, localized copy & public board privacy toggles"
        />

        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3.5 @xl:grid-cols-2 @3xl:grid-cols-3">
            <FormField
              htmlFor="ev-set-status"
              label="Event Lifecycle"
              tooltip="Only LIVE events accept guest spins."
            >
              <DropdownSelect
                id="ev-set-status"
                value={status}
                options={EVENT_STATUS_OPTIONS}
                onChange={setStatus}
                ariaLabel="Event lifecycle status"
              />
            </FormField>

            <FormField
              htmlFor="ev-set-budget"
              label="Budget Cap (PHP)"
              tooltip="Target maximum cash prize pool for this event."
              error={fieldErrors.budgetCapPhp ?? null}
              errorId="ev-set-budget-err"
            >
              <Input
                id="ev-set-budget"
                type="text"
                inputMode="numeric"
                prefixNode="₱"
                value={budgetCapInput}
                hasError={Boolean(fieldErrors.budgetCapPhp)}
                placeholder="e.g. 5000"
                onChange={(e) => {
                  setBudgetCapInput(sanitizeIntegerInput(e.target.value, 8));
                  if (fieldErrors.budgetCapPhp) {
                    setFieldErrors((prev) => ({ ...prev, budgetCapPhp: "" }));
                  }
                }}
                className="font-mono-tech font-bold text-[#fbcfe8]"
              />
            </FormField>

            <FormField
              htmlFor="ev-set-end"
              label="Event End Date"
              error={fieldErrors.endsDate ?? null}
              errorId="ev-set-end-err"
              className="@xl:col-span-2 @3xl:col-span-1"
            >
              <DatePicker
                value={endsDate}
                onChange={setEndsDate}
                placeholder="No end date"
                ariaLabel="Event end date"
                presets={END_DATE_PRESETS}
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 gap-3.5 @xl:grid-cols-2">
            <FormField
              htmlFor="ev-set-title-en"
              label="Headline (English)"
              error={fieldErrors.titleEn ?? null}
              errorId="ev-set-title-en-err"
            >
              <Input
                id="ev-set-title-en"
                type="text"
                maxLength={80}
                value={titleEn}
                hasError={Boolean(fieldErrors.titleEn)}
                placeholder="e.g. Pasko 2026 Aguinaldo Wheel"
                onChange={(e) => {
                  setTitleEn(e.target.value);
                  if (fieldErrors.titleEn) {
                    setFieldErrors((prev) => ({ ...prev, titleEn: "" }));
                  }
                }}
              />
            </FormField>

            <FormField
              htmlFor="ev-set-title-fil"
              label="Headline (Filipino)"
              error={fieldErrors.titleFil ?? null}
              errorId="ev-set-title-fil-err"
            >
              <Input
                id="ev-set-title-fil"
                type="text"
                maxLength={80}
                value={titleFil}
                hasError={Boolean(fieldErrors.titleFil)}
                placeholder="Optional Filipino headline"
                onChange={(e) => {
                  setTitleFil(e.target.value);
                  if (fieldErrors.titleFil) {
                    setFieldErrors((prev) => ({ ...prev, titleFil: "" }));
                  }
                }}
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 gap-3.5 @xl:grid-cols-2">
            <FormField
              htmlFor="ev-set-wall"
              label="Winners Board Title"
              error={fieldErrors.wallTitleEn ?? null}
              errorId="ev-set-wall-err"
            >
              <Input
                id="ev-set-wall"
                type="text"
                maxLength={60}
                value={wallTitleEn}
                hasError={Boolean(fieldErrors.wallTitleEn)}
                placeholder="e.g. Wall of Blessings"
                onChange={(e) => {
                  setWallTitleEn(e.target.value);
                  if (fieldErrors.wallTitleEn) {
                    setFieldErrors((prev) => ({ ...prev, wallTitleEn: "" }));
                  }
                }}
              />
            </FormField>

            <FormField
              htmlFor="ev-set-sub"
              label="Registration Subtitle"
              error={fieldErrors.subtitleEn ?? null}
              errorId="ev-set-sub-err"
            >
              <Input
                id="ev-set-sub"
                type="text"
                maxLength={180}
                value={subtitleEn}
                hasError={Boolean(fieldErrors.subtitleEn)}
                placeholder="e.g. Enter your details below to spin the 3D prize wheel."
                onChange={(e) => {
                  setSubtitleEn(e.target.value);
                  if (fieldErrors.subtitleEn) {
                    setFieldErrors((prev) => ({ ...prev, subtitleEn: "" }));
                  }
                }}
              />
            </FormField>
          </div>

          {/* 3D Guest Stage Scenery Selector */}
          <SceneryPicker value={themePreset} onChange={setThemePreset} />

          <div className="grid grid-cols-1 gap-3 pt-1 @xl:grid-cols-2 @3xl:grid-cols-3">
            <SwitchRow
              title="Show ₱ on Wall"
              description="Display cash prize amounts on the public board"
              checked={showAmounts}
              onChange={setShowAmounts}
            />

            <SwitchRow
              title="Guardian Field"
              description="Show optional guardian name input on guest registration"
              checked={showGuardianField}
              onChange={setShowGuardianField}
            />

            <SwitchRow
              title="Wheel Audio & Fanfare"
              description="Play peg ticks and win celebration sound effects"
              checked={soundsEnabled}
              onChange={setSoundsEnabled}
              className="@xl:col-span-2 @3xl:col-span-1"
            />
          </div>

          {/* Equal-Width Full-Width Action Footer */}
          <div
            className={`mt-5 grid w-full gap-2.5 border-t border-white/10 pt-4 ${
              hasChanges ? "grid-cols-2" : "grid-cols-1"
            }`}
          >
            {hasChanges && (
              <Tooltip content="Discard unsaved settings" className="w-full">
                <Button
                  variant="dangerPill"
                  size="md"
                  fullWidth
                  disabled={isSaving}
                  onClick={() => setConfirmAction("discard")}
                >
                  <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                  <span>Discard</span>
                </Button>
              </Tooltip>
            )}
            <Button
              variant="cmsPrimary"
              size="md"
              fullWidth
              loading={isSaving}
              disabled={isSaving}
              onClick={() => {
                if (validateBeforeSave()) {
                  setConfirmAction("save");
                }
              }}
            >
              {!isSaving && <Save className="h-4 w-4 shrink-0" />}
              <span>{isSaving ? "Saving" : "Save Settings"}</span>
            </Button>
          </div>
        </div>
      </SculptedCard>

      {/* Danger Zone: Delete non-live Draft / Paused / Ended event */}
      {event.id && (
        <SculptedCard className="border-rose-400/25 bg-rose-950/15">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-sm font-bold text-rose-200">Delete Event</p>
              <p className="mt-0.5 text-xs leading-relaxed text-white/65">
                {event.status === "live"
                  ? "Switch this event's status to Paused or Ended and save first before deleting."
                  : "Permanently deletes this event, its wheel prizes, invite links, and spin records. Recorded in the audit log."}
              </p>
            </div>
            <Button
              variant="dangerPill"
              size="sm"
              className="shrink-0 self-start sm:self-center"
              disabled={event.status === "live" || isDeleting || isSaving}
              onClick={() => setConfirmAction("delete")}
            >
              <Trash2 className="h-3.5 w-3.5 shrink-0" />
              <span>Delete Event</span>
            </Button>
          </div>
        </SculptedCard>
      )}

      <ConfirmModal
        open={confirmAction === "save"}
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => void handleSave()}
        title="Save Event Settings"
        description="Update this event's lifecycle status, budget cap, copy, and public board toggles?"
        icon={Save}
        confirmLabel="Save & Apply"
        isLoading={isSaving}
      />

      <ConfirmModal
        open={confirmAction === "discard"}
        onCancel={() => setConfirmAction(null)}
        onConfirm={handleDiscard}
        title="Discard Unsaved Changes"
        description="Revert all unsaved edits in Event Settings back to the saved state?"
        icon={RotateCcw}
        tone="danger"
        confirmLabel="Discard Changes"
      />

      <ConfirmModal
        open={confirmAction === "delete"}
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => void handleDeleteEvent()}
        title="Delete Event Permanently"
        description={`Permanently delete "${event.content.title.en || event.slug}" along with all its wedges, invites, and spin records? This cannot be undone.`}
        icon={Trash2}
        tone="danger"
        confirmLabel="Yes, Delete Event"
        isLoading={isDeleting}
      />
    </div>
  );
}
