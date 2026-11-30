import { createSupabaseServerClient, createSupabaseServiceClient } from "@/lib/supabase/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

/**
 * Supabase Auth callback route for Admin Magic Link logins (`/auth/callback`).
 * Supports both PKCE `?code=...` and `?token_hash=...&type=...`, then enforces
 * `public.admins` allowlist membership (`GEMINI.md` §4 #10).
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const typeParam = url.searchParams.get("type") as EmailOtpType | null;

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.redirect(new URL("/admin", url.origin));
  }

  let authError = false;
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      authError = true;
    }
  } else if (tokenHash && typeParam) {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: typeParam,
    });
    if (error) {
      authError = true;
    }
  }

  if (authError) {
    return NextResponse.redirect(new URL("/admin?authError=expired", url.origin));
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.redirect(new URL("/admin?authError=expired", url.origin));
  }

  const service = createSupabaseServiceClient();
  if (service) {
    const { data: adminRow } = await service
      .from("admins")
      .select("user_id")
      .eq("user_id", user.id)
      .maybeSingle();

    if (!adminRow) {
      await supabase.auth.signOut();
      return NextResponse.redirect(new URL("/admin?authError=unauthorized", url.origin));
    }
  }

  return NextResponse.redirect(new URL("/admin", url.origin));
}
