"use client";

import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { useEffect, useRef } from "react";

/**
 * Subscribes to Supabase Realtime `postgres_changes` on `public.spins` when Supabase
 * is configured, invoking `onUpdate` whenever a new spin lands or a payout status changes.
 * Honors `document.hidden` by deferring refreshes until the tab regains visibility (`GEMINI.md` §8).
 */
export function useRealtimeWall(onUpdate: () => void, enabled = true): void {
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

    document.addEventListener("visibilitychange", handleVisibility);

    const channel = client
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
      .subscribe();

    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      void client.removeChannel(channel);
    };
  }, [enabled]);
}
