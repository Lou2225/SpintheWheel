-- ============================================================================
-- Migration: 0002_prize_outcomes_and_realtime.sql
-- Project: Spin the Wheel — Pasko Edition ("Gabi ng Parol")
-- Adds:
--   1. Expanded prize outcome types (`cash` | `item` | `try_again` | `no_prize`)
--   2. Fractional percentage weights (`numeric(6,2)`) for balanced odds
--   3. Masked `code_hint` on `invites` (never stores plaintext invite codes)
--   4. Updated `public_wall` view + `fn_spin()` handling all 4 outcome types
--   5. Admin-only SQL analytics views (`security_invoker = true`)
--   6. Realtime publication for `public.spins`
-- ============================================================================

-- 1. Expand `prizes` for reward types and decimal percentage weights
alter table public.prizes
  add column if not exists reward_type text not null default 'cash'
    check (reward_type in ('cash', 'item', 'try_again', 'no_prize'));

alter table public.prizes
  alter column weight type numeric(6, 2) using weight::numeric(6, 2);

alter table public.prizes
  alter column weight set default 10.00;

-- 2. Add safe masked hint column to `invites` (e.g. `K7QX-••••`, never plaintext)
alter table public.invites
  add column if not exists code_hint text;

-- 3. Update `public_wall` view (masked GCash, hides amounts for non-cash or showAmounts=false, excludes void)
drop view if exists public.public_wall;

create view public.public_wall as
select
  s.id as spin_id,
  s.event_id,
  e.slug as event_slug,
  p.display_name,
  p.gcash_masked,
  pr.reward_type,
  pr.label as prize_label,
  pr.tier_name as prize_tier_name,
  case
    when pr.reward_type = 'cash' and coalesce((e.settings ->> 'showAmounts')::boolean, true)
      then pr.amount_php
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

-- 4. Upgrade atomic, idempotent `fn_spin` to support cash, item, try_again, and no_prize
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
  v_total_weight numeric := 0;
  v_rand_threshold numeric;
  v_running_weight numeric := 0;
  v_candidate record;
  v_jitter numeric(4, 3);
  v_new_spin public.spins%rowtype;
  v_payout_status text;
  v_public_amount integer;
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

  -- 2. Verify event state & expiration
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

  -- 4. IDEMPOTENCY CHECK: if participant already completed a final spin, return the original spin
  select *
  into v_existing_spin
  from public.spins
  where participant_id = v_participant.id;

  if found then
    select * into v_existing_prize from public.prizes where id = v_existing_spin.prize_id;
    v_public_amount := case
      when v_existing_prize.reward_type = 'cash'
        and coalesce((v_event.settings ->> 'showAmounts')::boolean, true)
      then v_existing_prize.amount_php
      else null
    end;

    return jsonb_build_object(
      'spinId', v_existing_spin.id,
      'prizeId', v_existing_spin.prize_id,
      'rewardType', v_existing_prize.reward_type,
      'segmentIndex', v_existing_spin.segment_index,
      'landingJitter', v_existing_spin.landing_jitter,
      'prizeLabel', v_existing_prize.label,
      'prizeTierName', v_existing_prize.tier_name,
      'amountPhp', v_public_amount,
      'prizeColor', v_existing_prize.color,
      'spunAtIso', v_existing_spin.spun_at,
      'idempotentReplay', true
    );
  end if;

  -- 5. Lock eligible active prizes in deterministic sort_order to prevent stock races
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

  -- 6. Weighted random selection among active in-stock prizes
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

  -- 7. Decrement finite stock if applicable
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

  -- 9. Special case: `try_again` grants a free bonus re-spin without consuming the invite
  if v_selected_prize.reward_type = 'try_again' then
    insert into public.audit_log (actor, action, payload)
    values (
      null,
      'guest_spin_try_again',
      jsonb_build_object(
        'event_id', v_event.id,
        'invite_id', v_invite.id,
        'participant_id', v_participant.id,
        'prize_id', v_selected_prize.id,
        'segment_index', v_segment_index
      )
    );

    return jsonb_build_object(
      'spinId', gen_random_uuid(),
      'prizeId', v_selected_prize.id,
      'rewardType', 'try_again',
      'segmentIndex', v_segment_index,
      'landingJitter', v_jitter,
      'prizeLabel', v_selected_prize.label,
      'prizeTierName', v_selected_prize.tier_name,
      'amountPhp', null,
      'prizeColor', v_selected_prize.color,
      'spunAtIso', now(),
      'idempotentReplay', false
    );
  end if;

  -- 10. Record final spin (`no_prize` is voided so it does not enter payout queue or public wall)
  v_payout_status := case
    when v_selected_prize.reward_type = 'no_prize' then 'void'
    else 'pending'
  end;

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
    v_payout_status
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
      'reward_type', v_selected_prize.reward_type,
      'amount_php', v_selected_prize.amount_php,
      'segment_index', v_segment_index
    )
  );

  v_public_amount := case
    when v_selected_prize.reward_type = 'cash'
      and coalesce((v_event.settings ->> 'showAmounts')::boolean, true)
    then v_selected_prize.amount_php
    else null
  end;

  return jsonb_build_object(
    'spinId', v_new_spin.id,
    'prizeId', v_selected_prize.id,
    'rewardType', v_selected_prize.reward_type,
    'segmentIndex', v_segment_index,
    'landingJitter', v_jitter,
    'prizeLabel', v_selected_prize.label,
    'prizeTierName', v_selected_prize.tier_name,
    'amountPhp', v_public_amount,
    'prizeColor', v_selected_prize.color,
    'spunAtIso', v_new_spin.spun_at,
    'idempotentReplay', false
  );
end;
$$;

-- 5. Admin-only SQL analytics views (`security_invoker = true` respects table RLS)
create or replace view public.v_funnel
with (security_invoker = true) as
select
  e.id as event_id,
  count(distinct i.id)::integer as invites_created,
  count(distinct i.id) filter (where i.first_opened_at is not null or i.status = 'used')::integer as invites_opened,
  count(distinct p.id)::integer as entries_submitted,
  count(distinct s.id) filter (where s.payout_status <> 'void')::integer as spins_completed
from public.events e
left join public.invites i on i.event_id = e.id
left join public.participants p on p.event_id = e.id
left join public.spins s on s.event_id = e.id
group by e.id;

create or replace view public.v_budget
with (security_invoker = true) as
select
  e.id as event_id,
  e.budget_cap_php,
  coalesce(sum(pr.amount_php) filter (where s.payout_status <> 'void' and pr.reward_type = 'cash'), 0)::integer as total_awarded_php,
  coalesce(sum(pr.amount_php) filter (where s.payout_status = 'sent' and pr.reward_type = 'cash'), 0)::integer as total_sent_php,
  coalesce(sum(pr.amount_php) filter (where s.payout_status = 'pending' and pr.reward_type = 'cash'), 0)::integer as total_pending_php
from public.events e
left join public.spins s on s.event_id = e.id
left join public.prizes pr on pr.id = s.prize_id
group by e.id, e.budget_cap_php;

create or replace view public.v_prize_distribution
with (security_invoker = true) as
select
  pr.event_id,
  pr.id as prize_id,
  pr.reward_type,
  pr.tier_name ->> 'en' as label,
  pr.color,
  pr.amount_php,
  pr.stock_remaining,
  count(s.id) filter (where s.payout_status <> 'void')::integer as win_count
from public.prizes pr
left join public.spins s on s.prize_id = pr.id
group by pr.event_id, pr.id, pr.reward_type, pr.tier_name, pr.color, pr.amount_php, pr.stock_remaining;

create or replace view public.v_payout_summary
with (security_invoker = true) as
select
  e.id as event_id,
  count(s.id) filter (where s.payout_status = 'pending')::integer as pending,
  count(s.id) filter (where s.payout_status = 'sent')::integer as sent,
  count(s.id) filter (where s.payout_status = 'failed')::integer as failed,
  count(s.id) filter (where s.payout_status = 'void')::integer as void
from public.events e
left join public.spins s on s.event_id = e.id
group by e.id;

create or replace view public.v_perf_by_tier
with (security_invoker = true) as
select
  event_id,
  quality_tier as tier,
  count(*)::integer as sessions,
  coalesce(round(avg(load_ms))::integer, 0) as avg_load_ms
from public.analytics_events
group by event_id, quality_tier;

-- 6. Enable Realtime notifications for new spins (public wall + admin live refresh)
do $$
begin
  alter publication supabase_realtime add table public.spins;
exception
  when duplicate_object then null;
  when undefined_object then null;
end;
$$;
