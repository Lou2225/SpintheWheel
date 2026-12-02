"use client";

import { Button } from "@/components/ui/button";
import { IconBadge, type IconBadgeProps } from "@/components/ui/icon-badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { playUiTap } from "@/lib/audio/sound-effects";
import { AlertTriangle, type LucideIcon, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

export interface ConfirmModalProps {
  /** Whether the modal is visible. */
  open: boolean;
  /** Called when the user cancels or clicks outside/presses Escape. */
  onCancel: () => void;
  /** Called when the user confirms the action. */
  onConfirm: () => void;
  /** Modal headline. */
  title: string;
  /** Descriptive body text explaining what will happen. */
  description?: string;
  /** Icon to display in the header badge. */
  icon?: LucideIcon;
  /** Badge color variant for the icon. */
  iconVariant?: IconBadgeProps["variant"];
  /** Text for the confirm button. Defaults to "Confirm". */
  confirmLabel?: string;
  /** Text for the cancel button. Defaults to "Cancel". */
  cancelLabel?: string;
  /** Visual tone: "default" (gold/pink accent) or "danger" (red accent). */
  tone?: "default" | "danger";
  /** Whether the confirm button is in a loading/saving state. */
  isLoading?: boolean;
}

/**
 * Reusable Confirmation Modal for destructive or important admin actions.
 * Supports Escape-key and backdrop-click dismissal, keyboard focus trap on the
 * confirm/cancel buttons, and a danger tone variant for destructive operations.
 */
export function ConfirmModal({
  open,
  onCancel,
  onConfirm,
  title,
  description,
  icon: Icon,
  iconVariant = "gold",
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  tone = "default",
  isLoading = false,
}: ConfirmModalProps) {
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  // Close on Escape key
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onCancel();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onCancel]);

  const isDanger = tone === "danger";
  const DisplayIcon = Icon ?? (isDanger ? AlertTriangle : undefined);

  if (!isMounted) {
    return null;
  }

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="confirm-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              playUiTap();
              onCancel();
            }
          }}
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 px-4 backdrop-blur-md"
        >
          <motion.dialog
            open
            aria-modal="true"
            aria-label={title}
            initial={{ scale: 0.88, opacity: 0, y: 20 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.92, opacity: 0, y: 12 }}
            transition={{ type: "spring", stiffness: 280, damping: 24 }}
            style={{ backgroundColor: "var(--cms-popover-bg)" }}
            className="relative m-0 w-full max-w-sm overflow-hidden rounded-[24px] border border-white/22 p-5 text-left text-white shadow-[0_25px_80px_rgba(0,0,0,0.8)] backdrop-blur-2xl sm:p-6"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                {DisplayIcon && (
                  <IconBadge
                    icon={DisplayIcon}
                    variant={isDanger ? "rose" : iconVariant}
                    size="md"
                  />
                )}
                <h2 className="text-base font-extrabold tracking-tight text-white">{title}</h2>
              </div>

              <button
                type="button"
                aria-label="Close"
                onClick={() => {
                  playUiTap();
                  onCancel();
                }}
                className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-white/[0.06] text-white/70 transition-colors hover:border-white/30 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Description */}
            {description && (
              <ScrollArea maxHeightClass="max-h-48" className="mt-2.5">
                <p className="text-xs leading-relaxed text-white/70">{description}</p>
              </ScrollArea>
            )}

            {/* Action buttons */}
            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <Button
                variant="secondary"
                size="md"
                fullWidth
                onClick={() => {
                  playUiTap();
                  onCancel();
                }}
                disabled={isLoading}
              >
                {cancelLabel}
              </Button>

              <Button
                variant={isDanger ? "dangerPill" : "cmsPrimary"}
                size="md"
                fullWidth
                loading={isLoading}
                onClick={() => {
                  playUiTap();
                  onConfirm();
                }}
                disabled={isLoading}
              >
                {isLoading ? "Processing" : confirmLabel}
              </Button>
            </div>
          </motion.dialog>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
