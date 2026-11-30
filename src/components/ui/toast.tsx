"use client";

import { IconBadge, type IconBadgeProps } from "@/components/ui/icon-badge";
import { playUiTap } from "@/lib/audio/sound-effects";
import { useReducedMotion } from "@/lib/perf/quality-tier";
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import {
  type ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

export type ToastVariant = "success" | "info" | "warning" | "error";

export interface ToastOptions {
  /** Primary notification text. */
  message: string;
  /** Optional short bold heading above the message. */
  title?: string;
  /** Visual variant ("success" | "info" | "warning" | "error"). Defaults to "success". */
  variant?: ToastVariant;
  /** Auto-dismiss delay in milliseconds. Defaults to 3800ms. */
  durationMs?: number;
}

interface ToastRecord extends Required<Pick<ToastOptions, "message" | "variant" | "durationMs">> {
  id: string;
  title?: string;
}

interface ToastContextValue {
  /** Trigger a floating toast notification. Accepts a message string or full options object. */
  toast: (options: ToastOptions | string) => void;
  /** Manually dismiss an active toast by id. */
  dismissToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const VARIANT_CONFIG: Record<
  ToastVariant,
  {
    icon: typeof CheckCircle2;
    badge: IconBadgeProps["variant"];
    border: string;
  }
> = {
  success: {
    icon: CheckCircle2,
    badge: "emerald",
    border: "border-emerald-400/40",
  },
  info: {
    icon: Info,
    badge: "gold",
    border: "border-[#fbcfe8]/45",
  },
  warning: {
    icon: AlertTriangle,
    badge: "amber",
    border: "border-amber-400/45",
  },
  error: {
    icon: XCircle,
    badge: "rose",
    border: "border-rose-400/45",
  },
};

/**
 * Provides app-wide reusable floating Toast notifications rendered in a fixed
 * non-layout-shifting overlay container (`z-[70]`).
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastRecord[]>([]);
  const timersRef = useRef<Map<string, number>>(new Map());
  const reducedMotion = useReducedMotion();

  const dismissToast = useCallback((id: string) => {
    const existingTimer = timersRef.current.get(id);
    if (existingTimer !== undefined) {
      window.clearTimeout(existingTimer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback(
    (input: ToastOptions | string) => {
      const opts: ToastOptions = typeof input === "string" ? { message: input } : input;
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const record: ToastRecord = {
        id,
        title: opts.title,
        message: opts.message,
        variant: opts.variant ?? "success",
        durationMs: opts.durationMs ?? 3800,
      };

      setToasts((prev) => [...prev.slice(-2), record]);

      if (record.durationMs > 0) {
        const timer = window.setTimeout(() => {
          dismissToast(id);
        }, record.durationMs);
        timersRef.current.set(id, timer);
      }
    },
    [dismissToast],
  );

  useEffect(() => {
    const map = timersRef.current;
    return () => {
      for (const timer of map.values()) {
        window.clearTimeout(timer);
      }
      map.clear();
    };
  }, []);

  const contextValue = useMemo(() => ({ toast, dismissToast }), [toast, dismissToast]);

  return (
    <ToastContext.Provider value={contextValue}>
      {children}

      <section
        aria-label="Notifications"
        aria-live="polite"
        className="pointer-events-none fixed right-4 bottom-20 left-4 z-[70] flex flex-col gap-2 sm:right-6 sm:bottom-6 sm:left-auto sm:w-full sm:max-w-sm"
      >
        <AnimatePresence initial={false}>
          {toasts.map((item) => {
            const cfg = VARIANT_CONFIG[item.variant];
            return (
              <motion.output
                key={item.id}
                layout={!reducedMotion}
                initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.96 }}
                animate={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
                exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.96 }}
                transition={{ duration: 0.18 }}
                style={{ backgroundColor: "var(--cms-popover-bg)" }}
                className={`pointer-events-auto flex items-start justify-between gap-3 rounded-2xl border ${cfg.border} px-3.5 py-3 text-white shadow-[0_18px_50px_rgba(0,0,0,0.68)] backdrop-blur-2xl`}
              >
                <div className="flex min-w-0 items-start gap-2.5">
                  <IconBadge icon={cfg.icon} variant={cfg.badge} size="sm" className="mt-0.5" />
                  <div className="min-w-0">
                    {item.title && (
                      <p className="font-nav-manrope text-xs font-bold text-white">{item.title}</p>
                    )}
                    <p className="text-xs leading-snug font-medium text-white/90">{item.message}</p>
                  </div>
                </div>

                <button
                  type="button"
                  aria-label="Dismiss notification"
                  onClick={() => {
                    playUiTap();
                    dismissToast(item.id);
                  }}
                  className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-white/[0.06] text-white/70 transition-colors hover:border-white/35 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </motion.output>
            );
          })}
        </AnimatePresence>
      </section>
    </ToastContext.Provider>
  );
}

/**
 * Hook for dispatching reusable toast notifications from any client component.
 */
export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return ctx;
}
