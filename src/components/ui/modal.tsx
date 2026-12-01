"use client";

import { Button } from "@/components/ui/button";
import { IconBadge, type IconBadgeProps } from "@/components/ui/icon-badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { playUiTap } from "@/lib/audio/sound-effects";
import { type LucideIcon, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { type ReactNode, useEffect, useState } from "react";
import { createPortal } from "react-dom";

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  icon?: LucideIcon;
  iconVariant?: IconBadgeProps["variant"];
  size?: "sm" | "md" | "lg";
  glowColorHex?: string;
  children: ReactNode;
  footer?: ReactNode;
}

/**
 * Reusable accessible Modal Dialog component (`<dialog open aria-modal="true">`).
 * Supports Escape-key dismissal, backdrop click dismissal, dynamic glow halo,
 * and smooth spring entrance/exit animations.
 */
export function Modal({
  open,
  onClose,
  title,
  subtitle,
  icon,
  iconVariant = "gold",
  size = "md",
  glowColorHex,
  children,
  footer,
}: ModalProps) {
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    if (!open) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  const maxWidthClass = size === "sm" ? "max-w-sm" : size === "lg" ? "max-w-xl" : "max-w-md";

  if (!isMounted) {
    return null;
  }

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="reusable-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              playUiTap();
              onClose();
            }
          }}
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 px-3 py-4 backdrop-blur-md sm:px-4"
        >
          <motion.dialog
            open
            aria-modal="true"
            aria-label={title ?? "Modal dialog"}
            initial={{ scale: 0.88, opacity: 0, y: 20 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.92, opacity: 0, y: 12 }}
            transition={{ type: "spring", stiffness: 280, damping: 24 }}
            style={{ backgroundColor: "var(--cms-popover-bg)" }}
            className={`relative m-0 flex max-h-[90dvh] w-full flex-col ${maxWidthClass} overflow-hidden rounded-[24px] border border-white/22 p-4 text-left text-white shadow-[0_25px_80px_rgba(0,0,0,0.8)] backdrop-blur-2xl sm:rounded-[28px] sm:p-6`}
          >
            {/* Optional Dynamic Top Glow Halo */}
            {glowColorHex && (
              <div
                className="pointer-events-none absolute -top-20 left-1/2 h-44 w-72 -translate-x-1/2 rounded-full opacity-45 blur-3xl"
                style={{ backgroundColor: glowColorHex }}
                aria-hidden="true"
              />
            )}

            {/* Modal Header */}
            <div className="relative z-10 flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                {icon && <IconBadge icon={icon} variant={iconVariant} size="md" />}
                {title && (
                  <div className="min-w-0">
                    <h2 className="truncate text-base font-extrabold tracking-tight text-white">
                      {title}
                    </h2>
                    {subtitle && (
                      <p className="mt-0.5 text-xs leading-snug text-white/60">{subtitle}</p>
                    )}
                  </div>
                )}
              </div>

              <Button
                variant="pill"
                size="icon"
                onClick={() => {
                  playUiTap();
                  onClose();
                }}
                aria-label="Close modal"
                className="h-8 w-8 shrink-0"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            {/* Modal Body */}
            <ScrollArea maxHeightClass="max-h-none" className="relative z-10 mt-4 min-h-0 flex-1">
              {children}
            </ScrollArea>

            {/* Optional Modal Footer */}
            {footer && (
              <div className="relative z-10 mt-4 flex shrink-0 flex-wrap items-center justify-end gap-2.5 border-t border-white/10 pt-3.5 sm:mt-5 sm:pt-4">
                {footer}
              </div>
            )}
          </motion.dialog>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
