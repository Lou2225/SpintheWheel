import crypto from "node:crypto";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient, createSupabaseServiceClient } from "@/lib/supabase/server";
import { cookies } from "next/headers";

export const LOCAL_ADMIN_COOKIE_NAME = "stw_admin_session";
const SESSION_TTL_SECONDS = 8 * 60 * 60; // 8 hours

export type AdminAuthMode = "supabase" | "local-passcode";

export interface AdminAuthStatus {
  mode: AdminAuthMode;
  authenticated: boolean;
  email: string | null;
  actorId: string | null;
  lastSignInAt: string | null;
}

export type RequireAdminResult =
  | { ok: true; actorId: string | null; email: string | null; mode: AdminAuthMode }
  | { ok: false; error: string };

function getSessionSecret(): string {
  const secret = process.env.INVITE_SESSION_SECRET?.trim() || process.env.ADMIN_PASSCODE?.trim();
  if (secret && secret.length >= 8) {
    return secret;
  }
  return "stw-local-dev-session-secret-change-in-prod";
}

/**
 * Signs a short-lived local admin session token using HMAC-SHA256.
 * Format: `<expiresAtSec>.<hexSignature>`
 */
export function signLocalAdminToken(
  nowMs = Date.now(),
  ttlSeconds = SESSION_TTL_SECONDS,
  secretOverride?: string,
): string {
  const expSec = Math.floor(nowMs / 1000) + ttlSeconds;
  const payload = `admin:${expSec}`;
  const sig = crypto
    .createHmac("sha256", secretOverride ?? getSessionSecret())
    .update(payload)
    .digest("hex");
  return `${expSec}.${sig}`;
}

/**
 * Verifies a signed local admin session token using constant-time HMAC comparison.
 */
export function verifyLocalAdminToken(
  token: string | undefined | null,
  nowMs = Date.now(),
  secretOverride?: string,
): boolean {
  if (!token) {
    return false;
  }
  const parts = token.split(".");
  if (parts.length !== 2) {
    return false;
  }
  const [expRaw, providedSig] = parts;
  if (!expRaw || !providedSig || !/^\d+$/.test(expRaw) || !/^[0-9a-f]{64}$/i.test(providedSig)) {
    return false;
  }

  const expSec = Number.parseInt(expRaw, 10);
  if (!Number.isFinite(expSec) || Math.floor(nowMs / 1000) >= expSec) {
    return false;
  }

  const expectedSig = crypto
    .createHmac("sha256", secretOverride ?? getSessionSecret())
    .update(`admin:${expSec}`)
    .digest("hex");

  const a = Buffer.from(providedSig, "hex");
  const b = Buffer.from(expectedSig, "hex");
  if (a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

/**
 * Issues an `httpOnly` signed cookie for local dev passcode sessions.
 */
export async function setLocalAdminSessionCookie(): Promise<void> {
  const token = signLocalAdminToken();
  const cookieStore = await cookies();
  cookieStore.set(LOCAL_ADMIN_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

/**
 * Clears the local dev admin session cookie.
 */
export async function clearLocalAdminSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(LOCAL_ADMIN_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

/**
 * Inspects the current Admin authentication state server-side:
 * - When Supabase is configured: requires an authenticated Supabase user AND presence in `public.admins` (`GEMINI.md` §4 #10).
 * - When running locally without Supabase credentials: verifies the signed `httpOnly` cookie set via `ADMIN_PASSCODE`.
 */
export async function getAdminAuthStatus(): Promise<AdminAuthStatus> {
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    const service = createSupabaseServiceClient();
    if (!supabase || !service) {
      return {
        mode: "supabase",
        authenticated: false,
        email: null,
        actorId: null,
        lastSignInAt: null,
      };
    }

    const { data: userData, error: userErr } = await supabase.auth.getUser();
    if (userErr || !userData.user) {
      return {
        mode: "supabase",
        authenticated: false,
        email: null,
        actorId: null,
        lastSignInAt: null,
      };
    }

    const { data: adminRow, error: adminErr } = await service
      .from("admins")
      .select("user_id")
      .eq("user_id", userData.user.id)
      .maybeSingle();

    if (adminErr || !adminRow) {
      return {
        mode: "supabase",
        authenticated: false,
        email: userData.user.email ?? null,
        actorId: null,
        lastSignInAt: null,
      };
    }

    return {
      mode: "supabase",
      authenticated: true,
      email: userData.user.email ?? null,
      actorId: userData.user.id,
      lastSignInAt: userData.user.last_sign_in_at ?? null,
    };
  }

  const cookieStore = await cookies();
  const cookieToken = cookieStore.get(LOCAL_ADMIN_COOKIE_NAME)?.value;
  const isValid = verifyLocalAdminToken(cookieToken);

  return {
    mode: "local-passcode",
    authenticated: isValid,
    email: isValid ? "Local Organizer" : null,
    actorId: null,
    lastSignInAt: null,
  };
}

/**
 * Server-side authorization guard enforced at the top of every Admin Server Action (`GEMINI.md` §4 #10).
 */
export async function requireAdminSession(): Promise<RequireAdminResult> {
  const status = await getAdminAuthStatus();
  if (!status.authenticated) {
    return {
      ok: false,
      error:
        status.mode === "supabase"
          ? "Unauthorized: sign in with an allowlisted Admin account."
          : "Unauthorized: unlock the Admin Studio with your organizer passcode first.",
    };
  }
  return {
    ok: true,
    actorId: status.actorId,
    email: status.email,
    mode: status.mode,
  };
}
