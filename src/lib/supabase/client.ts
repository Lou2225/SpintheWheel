"use client";

import { getSupabaseAnonKey, getSupabaseUrl } from "@/lib/supabase/config";
import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

let cachedBrowserClient: SupabaseClient | null = null;

/**
 * Returns a memoized browser Supabase client using only public anon credentials
 * (`NEXT_PUBLIC_SUPABASE_URL` + `NEXT_PUBLIC_SUPABASE_ANON_KEY`).
 * Returns `null` when Supabase env vars are not configured (local fallback mode).
 */
export function getSupabaseBrowserClient(): SupabaseClient | null {
  const url = getSupabaseUrl();
  const anonKey = getSupabaseAnonKey();
  if (!url || !anonKey) {
    return null;
  }
  if (!cachedBrowserClient) {
    cachedBrowserClient = createBrowserClient(url, anonKey);
  }
  return cachedBrowserClient;
}
