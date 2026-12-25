begin;

select plan(20);

select ok(
  not has_function_privilege('anon', 'public.generate_rise_subscription_meal_visits(date,text,integer,integer,text[])', 'execute'),
  'anonymous users cannot generate subscription meal visits'
);
select ok(
  has_function_privilege('authenticated', 'public.generate_rise_subscription_meal_visits(date,text,integer,integer,text[])', 'execute'),
  'authenticated users can generate subscription meal visits'
);

set local role authenticated;

select is(
  (select count(*) from public.generate_rise_subscription_meal_visits('2030-01-03', 'weekly', 0, 7, array['lunch'])),
  6::bigint,
  'a weekly lunch plan produces six visit candidates'
);
select is(
  (select count(*) from public.generate_rise_subscription_meal_visits('2030-01-03', 'weekly', 0, 7, array['dinner']) where meal_type = 'dinner'),
  6::bigint,
  'a weekly dinner plan produces six dinner candidates'
);
select is(
  (select count(*) from public.generate_rise_subscription_meal_visits('2030-01-03', 'weekly', 0, 7, array['dinner', 'lunch'])),
  12::bigint,
  'a twice-daily weekly plan produces twelve visit candidates'
);
select is(
  (select count(distinct service_date) from public.generate_rise_subscription_meal_visits('2030-01-03', 'weekly', 0, 7, array['lunch', 'dinner'])),
  6::bigint,
  'twice-daily visits cover six working dates'
);
select is(
  (select count(*) from public.generate_rise_subscription_meal_visits('2030-01-03', 'weekly', 0, 7, array['lunch', 'dinner']) where meal_type = 'lunch'),
  6::bigint,
  'each working date includes one lunch'
);
select is(
  (select count(*) from public.generate_rise_subscription_meal_visits('2030-01-03', 'weekly', 0, 7, array['lunch', 'dinner']) where meal_type = 'dinner'),
  6::bigint,
  'each working date includes one dinner'
);
select is(
  (select count(*) from public.generate_rise_subscription_meal_visits('2030-01-03', 'weekly', 0, 7, array['lunch', 'dinner']) where extract(isodow from service_date) = 7),
  0::bigint,
  'the weekly off has no visit candidates'
);
select is(
  (select array_agg(meal_type) from public.generate_rise_subscription_meal_visits('2030-01-03', 'weekly', 0, 7, array['dinner', 'lunch']) where service_date = '2030-01-03'),
  array['lunch', 'dinner']::text[],
  'meal candidates are returned in lunch-then-dinner order'
);
select is(
  (select count(*) from public.generate_rise_subscription_meal_visits('2032-01-31', 'monthly', 0, 7, array['lunch'])),
  25::bigint,
  'a monthly once-daily plan follows the actual leap-year period'
);
select is(
  (select count(*) from public.generate_rise_subscription_meal_visits('2032-01-31', 'monthly', 0, 7, array['lunch', 'dinner'])),
  50::bigint,
  'a monthly twice-daily plan generates both meals for each working date'
);
select throws_ok(
  $$ select * from public.generate_rise_subscription_meal_visits('2030-01-03', 'weekly', 0, 7, null) $$,
  'P0001', 'Choose lunch, dinner, or both for a recurring plan',
  'a missing meal selection is rejected'
);
select throws_ok(
  $$ select * from public.generate_rise_subscription_meal_visits('2030-01-03', 'weekly', 0, 7, array[]::text[]) $$,
  'P0001', 'Choose lunch, dinner, or both for a recurring plan',
  'an empty meal selection is rejected'
);
select throws_ok(
  $$ select * from public.generate_rise_subscription_meal_visits('2030-01-03', 'weekly', 0, 7, array['lunch', 'lunch']) $$,
  'P0001', 'Choose lunch, dinner, or both for a recurring plan',
  'duplicate meals are rejected'
);
select throws_ok(
  $$ select * from public.generate_rise_subscription_meal_visits('2030-01-03', 'weekly', 0, 7, array['breakfast']) $$,
  'P0001', 'Choose lunch, dinner, or both for a recurring plan',
  'breakfast is not offered for recurring plans'
);
select throws_ok(
  $$ select * from public.generate_rise_subscription_meal_visits('2030-01-03', 'weekly', 0, 7, array['lunch', null]) $$,
  'P0001', 'Choose lunch, dinner, or both for a recurring plan',
  'null meals cannot produce an incomplete plan'
);
select throws_ok(
  $$ select * from public.generate_rise_subscription_meal_visits('2030-01-03', 'weekly', 0, null, array['lunch']) $$,
  'P0001', 'Choose a weekly off from Monday (1) to Sunday (7)',
  'a weekly off must be supplied explicitly'
);
select throws_ok(
  $$ select * from public.generate_rise_subscription_meal_visits('2030-01-03', 'one_time', 0, 7, array['lunch']) $$,
  'P0001', 'Choose a valid subscription start, frequency and period',
  'one-time bookings cannot use the recurring visit generator'
);
select throws_ok(
  $$ select * from public.generate_rise_subscription_meal_visits('2030-01-03', 'weekly', 0, 7, array['lunch', 'dinner', 'lunch']) $$,
  'P0001', 'Choose lunch, dinner, or both for a recurring plan',
  'more than two daily meals are rejected'
);

select * from finish();
rollback;
