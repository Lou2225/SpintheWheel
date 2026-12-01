-- ============================================================================
-- Migration: 0005_fn_spin_budget_cap.sql
-- Project: Spin the Wheel — Pasko Edition ("Gabi ng Parol")
-- Enforces `events.budget_cap_php` atomically inside `public.fn_spin(uuid)`:
--   1. Locks the `events` row (`FOR UPDATE`) to serialize concurrent budget checks.
--   2. Computes `v_spent_php` across all non-void cash spins for the event.
--   3. Excludes cash prizes whose `amount_php` exceeds remaining budget
--      (`budget_cap_php - v_spent_php`) when `budget_cap_php > 0`.
--   4. Preserves `0003_role_grants_and_rpc_hardening.sql` execute restrictions.
-- ============================================================================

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
  v_spent_php integer := 0;
  v_remaining_budget integer := 0;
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

  -- 2. Lock event row to serialize concurrent budget-cap checks & verify lifecycle/expiry
  select *
  into v_event
  from public.events
  where id = v_invite.event_id
  for update;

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

  -- 4b. Compute remaining cash budget under `events.budget_cap_php`
  select coalesce(sum(pr.amount_php), 0)::integer
  into v_spent_php
  from public.spins s
  join public.prizes pr on pr.id = s.prize_id
  where s.event_id = v_event.id
    and s.payout_status <> 'void'
    and pr.reward_type = 'cash';

  v_remaining_budget := greatest(0, coalesce(v_event.budget_cap_php, 0) - v_spent_php);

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
      and (
        coalesce(v_event.budget_cap_php, 0) <= 0
        or reward_type <> 'cash'
        or amount_php <= v_remaining_budget
      )
    order by sort_order asc, id asc
    for update
  ) locked_eligible;

  if v_total_weight <= 0 then
    raise exception 'NO_PRIZES_IN_STOCK';
  end if;

  -- 6. Weighted random selection among active, in-stock, budget-eligible prizes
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
    if v_candidate.weight > 0
       and (v_candidate.stock_remaining is null or v_candidate.stock_remaining > 0)
       and (
         coalesce(v_event.budget_cap_php, 0) <= 0
         or v_candidate.reward_type <> 'cash'
         or v_candidate.amount_php <= v_remaining_budget
       )
    then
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

-- Re-enforce strict RPC execution permissions (`0003_role_grants_and_rpc_hardening.sql`)
revoke execute on function public.fn_spin(uuid) from public, anon, authenticated;
grant execute on function public.fn_spin(uuid) to service_role;
