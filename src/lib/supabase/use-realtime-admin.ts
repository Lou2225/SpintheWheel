"use client";

import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { subscribeLiveSync } from "@/lib/supabase/live-sync";
import { useEffect, useRef } from "react";

const ADMIN_REALTIME_TABLES = [
  "spins",
  "prizes",
  "invites",
  "events",
  "participants",
  "audit_log",
  "analytics_events",
] as const;

const DEBOUNCE_MS = 250;

/**
 * Subscribes to BOTH:
 * 1. Supabase Realtime `postgres_changes` on all admin-relevant tables (`spins`, `prizes`,
 *    `invites`, `events`, `participants`, `audit_log`, `analytics_events`), AND
 * 2. Zero-PII Realtime Broadcast sync pings from guest spins & other admin tabs.
 *
 * Debounces bursts into a single snapshot refresh and honors `document.hidden` (`GEMINI.md` §8).
 */
export function useRealtimeAdmin(onUpdate: () => void, enabled = true): void {
  const onUpdateRef = useRef(onUpdate);
  onUpdateRef.current = onUpdate;

  useEffect(() => {
    if (!enabled) {
      return;
    }
    const client = getSupabaseBrowserClient();
    if (!client) {
      return;
    }

    let pendingWhileHidden = false;
    let debounceTimer: number | null = null;

    const flush = () => {
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer);
        debounceTimer = null;
      }
      onUpdateRef.current();
    };

    const triggerRefresh = () => {
      if (typeof document !== "undefined" && document.hidden) {
        pendingWhileHidden = true;
        return;
      }
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer);
      }
      debounceTimer = window.setTimeout(flush, DEBOUNCE_MS);
    };

    const handleVisibility = () => {
      if (!document.hidden && pendingWhileHidden) {
        pendingWhileHidden = false;
        flush();
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);

    const unsubscribeBroadcast = subscribeLiveSync(() => {
      triggerRefresh();
    });

    let channel = client.channel("admin-realtime-all");
    for (const table of ADMIN_REALTIME_TABLES) {
      channel = channel.on(
        "postgres_changes",
        { event: "*", schema: "public", table },
        triggerRefresh,
      );
    }
    channel.subscribe();

    return () => {
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer);
      }
      document.removeEventListener("visibilitychange", handleVisibility);
      unsubscribeBroadcast();
      void client.removeChannel(channel);
    };
  }, [enabled]);
}
