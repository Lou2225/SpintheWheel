/**
 * Server-side Cloudflare Turnstile verification (`GEMINI.md` §3 & §4).
 * Never logs secrets or raw client PII.
 */

const TURNSTILE_TEST_SECRET = "1x0000000000000000000000000000000AA";
const TURNSTILE_VERIFY_ENDPOINT = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export function isTurnstileTestSecret(secret: string | undefined): boolean {
  if (!secret) {
    return true;
  }
  const trimmed = secret.trim();
  return !trimmed || trimmed === TURNSTILE_TEST_SECRET;
}

export interface TurnstileVerifyResult {
  ok: boolean;
  error?: string;
}

/**
 * Verifies a Cloudflare Turnstile response token against `siteverify`.
 * - In non-production with Cloudflare's official always-pass test key (or unset key),
 *   accepts test/non-empty tokens without failing offline dev environments.
 * - In production or when a real secret key is configured, enforces live verification.
 */
export async function verifyTurnstileToken(
  token: string | undefined | null,
  options?: {
    secretOverride?: string;
    nodeEnvOverride?: string;
    fetchImpl?: typeof fetch;
  },
): Promise<TurnstileVerifyResult> {
  const secret = options?.secretOverride ?? process.env.TURNSTILE_SECRET_KEY;
  const nodeEnv = options?.nodeEnvOverride ?? process.env.NODE_ENV;
  const cleanToken = token?.trim() ?? "";

  if (isTurnstileTestSecret(secret)) {
    if (nodeEnv === "production") {
      return {
        ok: false,
        error: "Bot protection is not configured on this server.",
      };
    }
    // Always-pass test key in local dev / unit test mode
    return { ok: true };
  }

  if (!cleanToken) {
    return {
      ok: false,
      error: "Please complete the quick security check before spinning.",
    };
  }

  const doFetch = options?.fetchImpl ?? fetch;
  try {
    const body = new URLSearchParams({
      secret: secret?.trim() ?? "",
      response: cleanToken,
    });

    const response = await doFetch(TURNSTILE_VERIFY_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body,
      cache: "no-store",
    });

    if (!response.ok) {
      return {
        ok: false,
        error: "Security verification service unavailable. Please try again.",
      };
    }

    const data = (await response.json()) as { success?: boolean };
    if (!data.success) {
      return {
        ok: false,
        error: "Security verification expired or failed. Please retry.",
      };
    }

    return { ok: true };
  } catch {
    return {
      ok: false,
      error: "Unable to complete security check. Please check your connection and try again.",
    };
  }
}
