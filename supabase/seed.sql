-- ============================================================================
-- Seed Data: "Pasko 2026 — Gabi ng Parol" Default Event & Prize Pool
-- ============================================================================

insert into public.events (
  id,
  slug,
  status,
  theme_preset,
  content,
  default_locale,
  settings,
  budget_cap_php,
  starts_at,
  ends_at
)
values (
  '11111111-1111-4111-8111-111111111111',
  'pasko-2026',
  'live',
  'gabi-ng-parol',
  '{
    "title": {
      "en": "Roleta ng Aguinaldo: Pasko 2026",
      "fil": "Roleta ng Aguinaldo: Pasko 2026"
    },
    "greeting": {
      "en": "Maligayang Pasko! Spin the giant Parol for your Pamasko blessing from Ninong.",
      "fil": "Maligayang Pasko! Paikutin ang Parol para sa iyong espesyal na Aguinaldo mula kay Ninong."
    },
    "wallTitle": {
      "en": "Wall of Blessings",
      "fil": "Wall of Blessings"
    },
    "resultHeadline": {
      "en": "Maligayang Pasko from Ninong!",
      "fil": "Maligayang Pasko mula kay Ninong!"
    }
  }'::jsonb,
  'en',
  '{
    "showAmounts": true,
    "soundsEnabled": true,
    "defaultVolume": 0.75,
    "showGuardianField": true,
    "introEnabled": true
  }'::jsonb,
  8000,
  '2026-12-01T00:00:00+08:00',
  '2026-12-31T23:59:59+08:00'
)
on conflict (slug) do nothing;

insert into public.prizes (
  event_id,
  label,
  tier_name,
  amount_php,
  weight,
  stock_total,
  stock_remaining,
  color,
  sort_order,
  is_active
)
values
  (
    '11111111-1111-4111-8111-111111111111',
    '{"en": "₱1,000 Grand Aguinaldo", "fil": "₱1,000 Grand Aguinaldo"}'::jsonb,
    '{"en": "Bituin ng Pasko", "fil": "Bituin ng Pasko"}'::jsonb,
    1000,
    5,
    1,
    1,
    '#F5B841',
    0,
    true
  ),
  (
    '11111111-1111-4111-8111-111111111111',
    '{"en": "₱500 Golden Parol", "fil": "₱500 Gintong Parol"}'::jsonb,
    '{"en": "Gintong Parol", "fil": "Gintong Parol"}'::jsonb,
    500,
    15,
    4,
    4,
    '#D92B3A',
    1,
    true
  ),
  (
    '11111111-1111-4111-8111-111111111111',
    '{"en": "₱300 Capiz Star", "fil": "₱300 Tala ng Capiz"}'::jsonb,
    '{"en": "Tala ng Capiz", "fil": "Tala ng Capiz"}'::jsonb,
    300,
    25,
    8,
    8,
    '#2E9E6B',
    2,
    true
  ),
  (
    '11111111-1111-4111-8111-111111111111',
    '{"en": "₱200 Noche Buena Treat", "fil": "₱200 Noche Buena Treat"}'::jsonb,
    '{"en": "Sinag ng Parol", "fil": "Sinag ng Parol"}'::jsonb,
    200,
    35,
    15,
    15,
    '#8C1D2E',
    3,
    true
  ),
  (
    '11111111-1111-4111-8111-111111111111',
    '{"en": "₱150 Simbang Gabi Blessing", "fil": "₱150 Biyaya ng Simbang Gabi"}'::jsonb,
    '{"en": "Kislap ng Pasko", "fil": "Kislap ng Pasko"}'::jsonb,
    150,
    40,
    20,
    20,
    '#D96B27',
    4,
    true
  ),
  (
    '11111111-1111-4111-8111-111111111111',
    '{"en": "₱100 Sweet Pamasko", "fil": "₱100 Matamis na Pamasko"}'::jsonb,
    '{"en": "Ngiti ng Pasko", "fil": "Ngiti ng Pasko"}'::jsonb,
    100,
    50,
    null,
    null,
    '#B82332',
    5,
    true
  );
