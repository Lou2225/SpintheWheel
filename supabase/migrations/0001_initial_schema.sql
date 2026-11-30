-- ============================================================================
-- Migration: 0001_initial_schema.sql
-- Project: Spin the Wheel — Pasko Edition ("Gabi ng Parol")
-- Enforces:
--   1. Server-authoritative, idempotent spin transaction (`fn_spin`)
--   2. One spin per invite AND per GCash number per event (DB unique constraints)
--   3. RA 10173 PII isolation (`participant_private` is admin-only via RLS)
--   4. Masked public view (`public_wall`) for guest reads
--   5. Zero-PII first-party analytics (`analytics_events`)
--   6. Atomic Postgres-backed rate limiting (`fn_check_rate_limit`)
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. Admins allowlist
create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.admins enable row level security;

-- Helper function: is the current Supabase user in the admins allowlist?
create or replace function public.is_admin()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.admins
    where user_id = auth.uid()
  );
$$;

create policy "Admins can view admin allowlist"
  on public.admins for select
  to authenticated
  using (public.is_admin());

-- 2. Events table (event-agnostic engine config)
create table public.events (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  status text not null default 'draft'
    check (status in ('draft', 'scheduled', 'live', 'paused', 'ended')),
  theme_preset text not null default 'gabi-ng-parol',
  theme_overrides jsonb not null default '{}'::jsonb,
  content jsonb not null default '{}'::jsonb,
  default_locale text not null default 'en'
    check (default_locale in ('en', 'fil')),
  settings jsonb not null default '{"showAmounts": true, "soundsEnabled": true, "defaultVolume": 0.75, "showGuardianField": true, "introEnabled": true}'::jsonb,
  budget_cap_php integer not null default 10000 check (budget_cap_php >= 0),
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.events enable row level security;

create policy "Admins have full access to events"
  on public.events for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 3. Prizes table (weighted pool with hard stock limits)
create table public.prizes (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  label jsonb not null default '{"en": "Mystery Blessing"}'::jsonb,
  tier_name jsonb not null default '{"en": "Golden Parol"}'::jsonb,
  amount_php integer not null check (amount_php >= 0),
  weight integer not null default 1 check (weight >= 0),
  stock_total integer check (stock_total is null or stock_total >= 0),
  stock_remaining integer check (stock_remaining is null or stock_remaining >= 0),
  color text not null default '#B82332',
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint prizes_stock_bounds_chk
    check (stock_total is null or (stock_remaining is not null and stock_remaining <= stock_total))
);

create index idx_prizes_event_sort on public.prizes (event_id, sort_order);
alter table public.prizes enable row level security;

create policy "Admins have full access to prizes"
  on public.prizes for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 4. Invites table (hashed codes, expiration, one-time use)
create table public.invites (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  code_hash text not null unique,
  nickname_hint text,
  status text not null default 'unused'
    check (status in ('unused', 'used', 'revoked')),
  expires_at timestamptz,
  first_opened_at timestamptz,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create index idx_invites_event_status on public.invites (event_id, status);
alter table public.invites enable row level security;

create policy "Admins have full access to invites"
  on public.invites for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 5. Participants table (publicly safe display name + masked GCash)
create table public.participants (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  invite_id uuid not null unique references public.invites (id) on delete restrict,
  display_name text not null check (char_length(display_name) between 2 and 50),
  gcash_masked text not null,
  created_at timestamptz not null default now()
);

create index idx_participants_event on public.participants (event_id);
alter table public.participants enable row level security;

create policy "Admins have full access to participants"
  on public.participants for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 6. Participant Private table (RA 10173 PII: full GCash number, admin-only via RLS)
create table public.participant_private (
  participant_id uuid primary key references public.participants (id) on delete cascade,
  event_id uuid not null references public.events (id) on delete cascade,
  gcash_number text not null check (gcash_number ~ '^09[0-9]{9}$'),
  guardian_name text,
  consent_given boolean not null default true check (consent_given = true),
  consent_at timestamptz not null default now(),
  -- Enforce ONE spin / registration per GCash number per event at the DB level
  constraint uq_participant_private_event_gcash unique (event_id, gcash_number)
);

alter table public.participant_private enable row level security;

create policy "ONLY Admins can read or modify participant_private"
  on public.participant_private for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 7. Spins table (one spin per participant, server-selected prize)
create table public.spins (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  participant_id uuid not null unique references public.participants (id) on delete restrict,
  prize_id uuid not null references public.prizes (id) on delete restrict,
  segment_index integer not null check (segment_index >= 0),
  landing_jitter numeric(4, 3) not null default 0.000
    check (landing_jitter between -0.350 and 0.350),
  payout_status text not null default 'pending'
    check (payout_status in ('pending', 'sent', 'failed', 'void')),
  payout_ref text,
  paid_at timestamptz,
  spun_at timestamptz not null default now()
);

create index idx_spins_event_spun_at on public.spins (event_id, spun_at desc);
alter table public.spins enable row level security;

create policy "Admins have full access to spins"
  on public.spins for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 8. Audit Log table (records every admin mutation and spin)
create table public.audit_log (
  id bigint generated always as identity primary key,
  actor uuid,
  action text not null,
  payload jsonb not null default '{}'::jsonb,
  at timestamptz not null default now()
);

alter table public.audit_log enable row level security;

create policy "Admins can view and insert audit_log"
  on public.audit_log for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 9. First-Party Analytics Events (strict allowlist, NO PII)
create table public.analytics_events (
  id bigint generated always as identity primary key,
  event_id uuid not null references public.events (id) on delete cascade,
  invite_id uuid references public.invites (id) on delete set null,
  name text not null check (
    name in (
      'invite_opened',
      'intro_skipped',
      'form_started',
      'form_submitted',
      'offline_queued',
      'spin_started',
      'spin_completed',
      'result_viewed',
      'wall_viewed'
    )
  ),
  quality_tier text not null default 'high'
    check (quality_tier in ('high', 'medium', 'low', 'reduced')),
  device_class text not null default 'mobile'
    check (device_class in ('mobile', 'tablet', 'desktop')),
  load_ms integer check (load_ms is null or (load_ms >= 0 and load_ms <= 120000)),
  props jsonb not null default '{}'::jsonb,
  at timestamptz not null default now()
);

create index idx_analytics_event_name on public.analytics_events (event_id, name, at desc);
alter table public.analytics_events enable row level security;

create policy "Admins can read analytics_events"
  on public.analytics_events for select
  to authenticated
  using (public.is_admin());

-- 10. Postgres-backed Rate Limiter table (server-only via RLS)
create table public.rate_limits (
  bucket_key text primary key,
  hit_count integer not null default 1,
  window_started_at timestamptz not null default now()
);

alter table public.rate_limits enable row level security;
-- No public or authenticated policies: accessible only by service_role / security definer RPC

create or replace function public.fn_check_rate_limit(
  p_bucket_key text,
  p_max_hits integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := now();
  v_count integer;
  v_started timestamptz;
begin
  insert into public.rate_limits (bucket_key, hit_count, window_started_at)
  values (p_bucket_key, 1, v_now)
  on conflict (bucket_key) do update
    set hit_count = case
      when public.rate_limits.window_started_at + make_interval(secs => p_window_seconds) <= v_now
        then 1
      else public.rate_limits.hit_count + 1
    end,
    window_started_at = case
      when public.rate_limits.window_started_at + make_interval(secs => p_window_seconds) <= v_now
        then v_now
      else public.rate_limits.window_started_at
    end
  returning hit_count, window_started_at into v_count, v_started;

  return v_count <= p_max_hits;
end;
$$;

-- 11. Public Wall View (masked GCash, respects showAmounts setting)
create or replace view public.public_wall as
select
  s.id as spin_id,
  s.event_id,
  e.slug as event_slug,
  p.display_name,
  p.gcash_masked,
  pr.label as prize_label,
  pr.tier_name as prize_tier_name,
  case
    when coalesce((e.settings ->> 'showAmounts')::boolean, true) then pr.amount_php
    else null
  end as amount_php,
  pr.color as prize_color,
  s.spun_at
from public.spins s
join public.participants p on p.id = s.participant_id
join public.prizes pr on pr.id = s.prize_id
join public.events e on e.id = s.event_id
where s.payout_status <> 'void';

grant select on public.public_wall to anon, authenticated;

-- 12. Atomic, Idempotent, Server-Authoritative Spin Transaction (`fn_spin`)
create or replace function public.fn_spin(p_invite_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_invite public.invites%rowtype;
  v_event public.events%rowtype;
  v_participant public.participants%rowtype;
  v_existing_spin public.spins%rowtype;
  v_existing_prize public.prizes%rowtype;
  v_selected_prize public.prizes%rowtype;
  v_segment_index integer;
  v_total_weight bigint;
  v_rand_threshold numeric;
  v_running_weight bigint := 0;
  v_candidate record;
  v_jitter numeric(4, 3);
  v_new_spin public.spins%rowtype;
begin
  -- 1. Lock the invite row to serialize concurrent spin requests for the same invite
  select *
  into v_invite
  from public.invites
  where id = p_invite_id
  for update;

  if not found then
    raise exception 'INVITE_NOT_FOUND';
  end if;

  if v_invite.status = 'revoked' then
    raise exception 'INVITE_REVOKED';
  end if;

  -- 2. Lock and verify event state & expiration
  select *
  into v_event
  from public.events
  where id = v_invite.event_id;

  if not found or v_event.status <> 'live' then
    raise exception 'EVENT_NOT_LIVE';
  end if;

  if coalesce(v_invite.expires_at, v_event.ends_at) is not null
     and now() >= coalesce(v_invite.expires_at, v_event.ends_at) then
    raise exception 'INVITE_EXPIRED';
  end if;

  -- 3. Verify participant entry exists for this invite
  select *
  into v_participant
  from public.participants
  where invite_id = v_invite.id;

  if not found then
    raise exception 'PARTICIPANT_ENTRY_REQUIRED';
  end if;

  -- 4. IDEMPOTENCY CHECK: if participant already spun, return the original spin!
  select *
  into v_existing_spin
  from public.spins
  where participant_id = v_participant.id;

  if found then
    select * into v_existing_prize from public.prizes where id = v_existing_spin.prize_id;
    return jsonb_build_object(
      'spinId', v_existing_spin.id,
      'prizeId', v_existing_spin.prize_id,
      'segmentIndex', v_existing_spin.segment_index,
      'landingJitter', v_existing_spin.landing_jitter,
      'prizeLabel', v_existing_prize.label,
      'prizeTierName', v_existing_prize.tier_name,
      'amountPhp', v_existing_prize.amount_php,
      'prizeColor', v_existing_prize.color,
      'idempotentReplay', true
    );
  end if;

  -- 5. Lock all active prizes for this event in deterministic sort_order
  select coalesce(sum(weight), 0)
  into v_total_weight
  from (
    select id, weight
    from public.prizes
    where event_id = v_event.id
      and is_active = true
      and weight > 0
      and (stock_remaining is null or stock_remaining > 0)
    order by sort_order asc, id asc
    for update
  ) locked_eligible;

  if v_total_weight <= 0 then
    raise exception 'NO_PRIZES_IN_STOCK';
  end if;

  -- 6. Weighted random selection among in-stock prizes
  v_rand_threshold := random() * v_total_weight;

  for v_candidate in
    select
      pr.*,
      (row_number() over (order by pr.sort_order asc, pr.id asc) - 1)::integer as computed_segment_idx
    from public.prizes pr
    where pr.event_id = v_event.id
      and pr.is_active = true
    order by pr.sort_order asc, pr.id asc
  loop
    if v_candidate.weight > 0 and (v_candidate.stock_remaining is null or v_candidate.stock_remaining > 0) then
      v_running_weight := v_running_weight + v_candidate.weight;
      if v_rand_threshold < v_running_weight and v_selected_prize.id is null then
        select * into v_selected_prize from public.prizes where id = v_candidate.id;
        v_segment_index := v_candidate.computed_segment_idx;
      end if;
    end if;
  end loop;

  if v_selected_prize.id is null then
    raise exception 'PRIZE_SELECTION_FAILED';
  end if;

  -- 7. Decrement stock if finite
  if v_selected_prize.stock_remaining is not null then
    update public.prizes
    set stock_remaining = stock_remaining - 1
    where id = v_selected_prize.id
      and stock_remaining > 0;

    if not found then
      raise exception 'PRIZE_OUT_OF_STOCK_RACE';
    end if;
  end if;

  -- 8. Generate visual landing jitter in [-0.300, 0.300]
  v_jitter := round(((random() * 0.600) - 0.300)::numeric, 3);

  -- 9. Record the spin, mark invite as used, and write audit log
  insert into public.spins (
    event_id,
    participant_id,
    prize_id,
    segment_index,
    landing_jitter,
    payout_status
  )
  values (
    v_event.id,
    v_participant.id,
    v_selected_prize.id,
    v_segment_index,
    v_jitter,
    'pending'
  )
  returning * into v_new_spin;

  update public.invites
  set status = 'used',
      used_at = now()
  where id = v_invite.id;

  insert into public.audit_log (actor, action, payload)
  values (
    null,
    'guest_spin_completed',
    jsonb_build_object(
      'event_id', v_event.id,
      'invite_id', v_invite.id,
      'participant_id', v_participant.id,
      'spin_id', v_new_spin.id,
      'prize_id', v_selected_prize.id,
      'amount_php', v_selected_prize.amount_php,
      'segment_index', v_segment_index
    )
  );

  return jsonb_build_object(
    'spinId', v_new_spin.id,
    'prizeId', v_selected_prize.id,
    'segmentIndex', v_segment_index,
    'landingJitter', v_jitter,
    'prizeLabel', v_selected_prize.label,
    'prizeTierName', v_selected_prize.tier_name,
    'amountPhp', v_selected_prize.amount_php,
    'prizeColor', v_selected_prize.color,
    'idempotentReplay', false
  );
end;
$$;
