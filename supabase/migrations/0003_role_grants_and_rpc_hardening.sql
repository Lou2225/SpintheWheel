-- ============================================================================
-- Migration: 0003_role_grants_and_rpc_hardening.sql
-- Project: Spin the Wheel — Pasko Edition ("Gabi ng Parol")
-- Enforces:
--   1. Explicit Postgres schema, table, sequence, and view grants for
--      `service_role`, `authenticated` (gated by `is_admin()` RLS), and `anon`
--      (`public_wall` view only, zero direct base-table access).
--   2. Restricts `SECURITY DEFINER` RPC execution (`fn_spin`,
--      `fn_check_rate_limit`) exclusively to `service_role` so anonymous
--      clients cannot call `fn_spin` directly via PostgREST.
-- ============================================================================

-- 1. Schema usage
grant usage on schema public to anon, authenticated, service_role;

-- 2. service_role: full access for Server Actions & atomic RPCs
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
grant select on
  public.v_funnel,
  public.v_budget,
  public.v_prize_distribution,
  public.v_payout_summary,
  public.v_perf_by_tier
  to service_role;

-- 3. authenticated: table privileges strictly gated by existing is_admin() RLS policies
grant select on
  public.admins,
  public.analytics_events,
  public.v_funnel,
  public.v_budget,
  public.v_prize_distribution,
  public.v_payout_summary,
  public.v_perf_by_tier
  to authenticated;

grant select, insert, update, delete on
  public.events,
  public.prizes,
  public.invites,
  public.participants,
  public.participant_private,
  public.spins
  to authenticated;

grant select, insert on public.audit_log to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- 4. anon: strictly public_wall view only (zero base-table access)
revoke all on all tables in schema public from anon;
grant select on public.public_wall to anon, authenticated, service_role;

-- 5. Harden SECURITY DEFINER RPCs: callable ONLY by service_role
revoke execute on function public.fn_spin(uuid) from public, anon, authenticated;
revoke execute on function public.fn_check_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.fn_spin(uuid) to service_role;
grant execute on function public.fn_check_rate_limit(text, integer, integer) to service_role;
