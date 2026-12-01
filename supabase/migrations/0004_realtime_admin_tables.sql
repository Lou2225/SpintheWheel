-- ============================================================================
-- Migration: 0004_realtime_admin_tables.sql
-- Adds all admin & live-config tables to the `supabase_realtime` publication
-- so Admin Overview/Workspace AND open Guest pages reflect changes immediately
-- without manual refresh (`public.spins` was already added in migration 0002).
-- ============================================================================

do $$
begin
  alter publication supabase_realtime add table public.events;
exception
  when duplicate_object then null;
  when undefined_object then null;
end;
$$;

do $$
begin
  alter publication supabase_realtime add table public.prizes;
exception
  when duplicate_object then null;
  when undefined_object then null;
end;
$$;

do $$
begin
  alter publication supabase_realtime add table public.invites;
exception
  when duplicate_object then null;
  when undefined_object then null;
end;
$$;

do $$
begin
  alter publication supabase_realtime add table public.participants;
exception
  when duplicate_object then null;
  when undefined_object then null;
end;
$$;

do $$
begin
  alter publication supabase_realtime add table public.audit_log;
exception
  when duplicate_object then null;
  when undefined_object then null;
end;
$$;

do $$
begin
  alter publication supabase_realtime add table public.analytics_events;
exception
  when duplicate_object then null;
  when undefined_object then null;
end;
$$;
