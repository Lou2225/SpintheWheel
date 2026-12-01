"use client";

import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { subscribeLiveSync } from "@/lib/supabase/live-sync";
import { useEffect, useRef } from "react";

const WALL_FALLBACK_POLL_MS = 10_000;

/**
 * Keeps the public Winners Board real-time for both anonymous guests and authenticated admins:
 * - Listens to zero-PII Supabase Realtime Broadcast pings (`wall` / `admin`) so anonymous guests
 *   get instant updates without needing direct RLS table access (`GEMINI.md` §4 #5).
 * - Also listens to `postgres_changes` on `public.spins` when authenticated.
 * - Includes a visibility-aware fallback refresh on tab focus / periodic sync.
 * Honors `document.hidden` by deferring refreshes until the tab regains visibility (`GEMINI.md` §8).
 */
export function useRealtimeWall(onUpdate: () => void, enabled = true): void {
  const onUpdateRef = useRef(onUpdate);
  onUpdateRef.current = onUpdate;

  useEffect(() => {
    if (!enabled) {
      return;
    }

    let pendingWhileHidden = false;

    const triggerRefresh = () => {
      if (typeof document !== "undefined" && document.hidden) {
        pendingWhileHidden = true;
        return;
      }
      onUpdateRef.current();
    };

    const handleVisibility = () => {
      if (!document.hidden && pendingWhileHidden) {
        pendingWhileHidden = false;
        onUpdateRef.current();
      }
    };

    const handleFocus = () => {
      if (typeof document === "undefined" || !document.hidden) {
        onUpdateRef.current();
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("focus", handleFocus);

    const unsubscribeBroadcast = subscribeLiveSync((kind) => {
      if (kind === "wall" || kind === "admin") {
        triggerRefresh();
      }
    });

    const client = getSupabaseBrowserClient();
    const channel = client
      ? client
          .channel("public-spins-realtime")
          .on(
            "postgres_changes",
            {
              event: "*",
              schema: "public",
              table: "spins",
            },
            triggerRefresh,
          )
          .subscribe()
      : null;

    const pollTimer = window.setInterval(() => {
      if (typeof document !== "undefined" && !document.hidden) {
        onUpdateRef.current();
      }
    }, WALL_FALLBACK_POLL_MS);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("focus", handleFocus);
      window.clearInterval(pollTimer);
      unsubscribeBroadcast();
      if (client && channel) {
        void client.removeChannel(channel);
      }
    };
  }, [enabled]);
}
