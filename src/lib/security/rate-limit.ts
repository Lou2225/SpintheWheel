import crypto from "node:crypto";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import { headers } from "next/headers";

interface LocalBucket {
  hitCount: number;
  windowStartedAtMs: number;
}

const localBuckets = new Map<string, LocalBucket>();

/**
 * Pure sliding-window in-memory rate-limit check used in local dev (when Supabase is not configured)
 * and unit tests.
 */
export function checkInMemoryRateLimit(
  bucketKey: string,
  maxHits: number,
  windowSeconds: number,
  nowMs = Date.now(),
): boolean {
  const windowMs = windowSeconds * 1000;
  const existing = localBuckets.get(bucketKey);

  if (!existing || existing.windowStartedAtMs + windowMs <= nowMs) {
    localBuckets.set(bucketKey, { hitCount: 1, windowStartedAtMs: nowMs });
    return 1 <= maxHits;
  }

  const nextCount = existing.hitCount + 1;
  localBuckets.set(bucketKey, {
    hitCount: nextCount,
    windowStartedAtMs: existing.windowStartedAtMs,
  });
  return nextCount <= maxHits;
}

export function resetInMemoryRateLimits(): void {
  localBuckets.clear();
}

function hashClientKey(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex").slice(0, 24);
}

async function resolveHashedClientIp(): Promise<string> {
  try {
    const hdrs = await headers();
    const forwarded = hdrs.get("x-forwarded-for");
    const firstHop = forwarded?.split(",")[0]?.trim();
    const realIp = firstHop || hdrs.get("x-real-ip")?.trim() || "local";
    return hashClientKey(realIp);
  } catch {
    return "local";
  }
}

/**
 * Enforces Postgres-backed rate limiting (`fn_check_rate_limit`) when Supabase is configured,
 * falling back to an in-memory window in local dev (`GEMINI.md` §4 #7).
 * Never stores raw IP addresses — only a truncated SHA-256 digest.
 */
export async function checkServerRateLimit(params: {
  scope: string;
  identifier?: string;
  maxHits: number;
  windowSeconds: number;
}): Promise<boolean> {
  const ipHash = await resolveHashedClientIp();
  const idPart = params.identifier ? `:${hashClientKey(params.identifier)}` : "";
  const bucketKey = `${params.scope}:${ipHash}${idPart}`;

  if (isSupabaseConfigured()) {
    const service = createSupabaseServiceClient();
    if (service) {
      const { data, error } = await service.rpc("fn_check_rate_limit", {
        p_bucket_key: bucketKey,
        p_max_hits: params.maxHits,
        p_window_seconds: params.windowSeconds,
      });
      if (!error && typeof data === "boolean") {
        return data;
      }
    }
  }

  return checkInMemoryRateLimit(bucketKey, params.maxHits, params.windowSeconds);
}
