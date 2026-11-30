import {
  getSupabaseAnonKey,
  getSupabaseServiceRoleKey,
  getSupabaseUrl,
} from "@/lib/supabase/config";
import { createServerClient } from "@supabase/ssr";
import { type SupabaseClient, createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";

/**
 * Server-only SSR Supabase client bound to Next.js cookies (`@supabase/ssr`).
 * Used for Supabase Auth session checks and RLS-scoped Admin queries.
 */
export async function createSupabaseServerClient(): Promise<SupabaseClient | null> {
  const url = getSupabaseUrl();
  const anonKey = getSupabaseAnonKey();
  if (!url || !anonKey) {
    return null;
  }

  const cookieStore = await cookies();
  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Server Components cannot mutate cookies during render; Server Actions & Route Handlers can.
        }
      },
    },
  });
}

/**
 * Server-only privileged Supabase client using `SUPABASE_SERVICE_ROLE_KEY`.
 * Strictly confined to Server Actions & server modules — never imported into client bundles (`GEMINI.md` §4 #6).
 * Used for:
 * - Guest write flows (since guests have zero direct table RLS access)
 * - Atomic RPCs (`fn_spin`, `fn_check_rate_limit`)
 * - Audited admin mutations after `requireAdminSession()` succeeds
 */
export function createSupabaseServiceClient(): SupabaseClient | null {
  const url = getSupabaseUrl();
  const serviceKey = getSupabaseServiceRoleKey();
  if (!url || !serviceKey) {
    return null;
  }

  return createClient(url, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
