"use client";

import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { RealtimeChannel } from "@supabase/supabase-js";

export type LiveSyncKind = "wall" | "event" | "admin";

type LiveSyncListener = (kind: LiveSyncKind) => void;

const CHANNEL_NAME = "stw-public-live-sync";

let sharedChannel: RealtimeChannel | null = null;
let isJoined = false;
const listeners = new Set<LiveSyncListener>();

function ensureSharedChannel(): RealtimeChannel | null {
  if (typeof window === "undefined") {
    return null;
  }
  const client = getSupabaseBrowserClient();
  if (!client) {
    return null;
  }
  if (!sharedChannel) {
    sharedChannel = client
      .channel(CHANNEL_NAME, {
        config: {
          broadcast: { self: false },
        },
      })
      .on("broadcast", { event: "sync" }, (msg) => {
        const rawKind = (msg.payload as { kind?: unknown } | undefined)?.kind;
        if (rawKind === "wall" || rawKind === "event" || rawKind === "admin") {
          for (const listener of listeners) {
            listener(rawKind);
          }
        }
      })
      .subscribe((status) => {
        isJoined = status === "SUBSCRIBED";
      });
  }
  return sharedChannel;
}

/**
 * Registers a listener for zero-PII Supabase Realtime Broadcast sync signals.
 * Safe for both anonymous guests and admins without weakening table RLS (`GEMINI.md` §4 #5).
 */
export function subscribeLiveSync(listener: LiveSyncListener): () => void {
  listeners.add(listener);
  ensureSharedChannel();

  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && sharedChannel) {
      const client = getSupabaseBrowserClient();
      const ch = sharedChannel;
      sharedChannel = null;
      isJoined = false;
      if (client) {
        void client.removeChannel(ch);
      }
    }
  };
}

/**
 * Emits a lightweight zero-PII sync ping (`{ kind }`) over Supabase Realtime Broadcast
 * so other connected Admin and Guest tabs refresh immediately via Server Actions.
 */
export function broadcastLiveSync(kind: LiveSyncKind): void {
  const ch = ensureSharedChannel();
  if (!ch) {
    return;
  }
  if (isJoined) {
    void ch.send({
      type: "broadcast",
      event: "sync",
      payload: { kind },
    });
    return;
  }
  // If called before the channel finishes joining, attempt best-effort send shortly after.
  window.setTimeout(() => {
    if (sharedChannel && isJoined) {
      void sharedChannel.send({
        type: "broadcast",
        event: "sync",
        payload: { kind },
      });
    }
  }, 400);
}
