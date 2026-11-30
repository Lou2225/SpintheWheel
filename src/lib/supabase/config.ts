/**
 * Supabase environment configuration helpers (`GEMINI.md` §4 #6).
 * Only `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` may reach the browser.
 * `SUPABASE_SERVICE_ROLE_KEY` is strictly server-only.
 */

const PLACEHOLDER_MARKERS = [
  "your-project.supabase.co",
  "your-anon-key-placeholder",
  "your-publishable-key-placeholder",
  "your-service-role-key-placeholder",
  "your-secret-key-placeholder",
];

function isRealEnvValue(val: string | undefined): val is string {
  if (!val) {
    return false;
  }
  const trimmed = val.trim();
  if (!trimmed) {
    return false;
  }
  return !PLACEHOLDER_MARKERS.some((marker) => trimmed.includes(marker));
}

export function getSupabaseUrl(): string | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  return isRealEnvValue(url) ? url.trim() : null;
}

export function getSupabaseAnonKey(): string | null {
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return isRealEnvValue(key) ? key.trim() : null;
}

/**
 * Returns true when browser-safe Supabase public env vars are configured.
 */
export function isSupabasePublicConfigured(): boolean {
  return Boolean(getSupabaseUrl() && getSupabaseAnonKey());
}

/**
 * Server-only: returns the Supabase Secret / Service Role Key, or `null` if not configured.
 * Throws immediately if accidentally invoked in a browser context (`GEMINI.md` §4 #6).
 */
export function getSupabaseServiceRoleKey(): string | null {
  if (typeof window !== "undefined") {
    throw new Error(
      "SUPABASE_SECRET_KEY / SUPABASE_SERVICE_ROLE_KEY must never be accessed from client code.",
    );
  }
  const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  return isRealEnvValue(key) ? key.trim() : null;
}

/**
 * Server-only: returns true when full Supabase persistence (URL + Anon + Service Role) is configured.
 */
export function isSupabaseConfigured(): boolean {
  if (typeof window !== "undefined") {
    return false;
  }
  return Boolean(getSupabaseUrl() && getSupabaseAnonKey() && getSupabaseServiceRoleKey());
}
