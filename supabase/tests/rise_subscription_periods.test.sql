begin;

select plan(13);

select ok(
  not has_function_privilege('anon', 'public.calculate_rise_subscription_period(date,text,integer)', 'execute'),
  'anonymous users cannot calculate subscription periods'
);
select ok(
  has_function_privilege('authenticated', 'public.calculate_rise_subscription_period(date,text,integer)', 'execute'),
  'authenticated users can calculate subscription periods'
);

set local role service_role;

update public.platform_settings
set numeric_value = 20
where key = 'rise_default_travel_minutes';

update public.platform_settings
set numeric_value = 6
where key = 'rise_visit_buffer_minutes';

select is(
  (select numeric_value from public.platform_settings
   where key = 'rise_default_travel_minutes'),
  20::numeric,
  'the temporary travel estimate can be set to 20 minutes per trip'
);
select is(
  (select numeric_value from public.platform_settings
   where key = 'rise_visit_buffer_minutes'),
  6::numeric,
  'the transition buffer can be set to 6 minutes per visit'
);
select is(
  (select period_start from public.calculate_rise_subscription_period('2030-01-03', 'weekly', 0)),
  '2030-01-03'::date,
  'the first weekly period starts on the chosen date'
);
select is(
  (select period_end_exclusive from public.calculate_rise_subscription_period('2030-01-03', 'weekly', 0)),
  '2030-01-10'::date,
  'the weekly period covers seven days'
);
select is(
  (select period_start from public.calculate_rise_subscription_period('2030-01-03', 'weekly', 1)),
  '2030-01-10'::date,
  'a weekly renewal starts after the preceding period'
);
select is(
  (select period_end_exclusive from public.calculate_rise_subscription_period('2031-01-31', 'monthly', 0)),
  '2031-02-28'::date,
  'a monthly period clamps to the end of a shorter month'
);
select is(
  (select period_end_exclusive from public.calculate_rise_subscription_period('2032-01-31', 'monthly', 0)),
  '2032-02-29'::date,
  'a monthly period accounts for leap years'
);
select is(
  (select period_start from public.calculate_rise_subscription_period('2031-01-31', 'monthly', 1)),
  '2031-02-28'::date,
  'monthly renewal begins at the preceding exclusive end'
);
select is(
  (select period_end_exclusive from public.calculate_rise_subscription_period('2031-01-31', 'monthly', 1)),
  '2031-03-31'::date,
  'monthly renewal remains anchored to the original start date'
);
select throws_ok(
  $$ select * from public.calculate_rise_subscription_period('2030-01-03', 'weekly', -1) $$,
  'P0001', 'Choose a valid subscription start, frequency and period',
  'negative renewal indexes are rejected'
);
select throws_ok(
  $$ select * from public.calculate_rise_subscription_period('2030-01-03', 'one_time', 0) $$,
  'P0001', 'Choose a valid subscription start, frequency and period',
  'one-time bookings do not have subscription periods'
);

select * from finish();
rollback;
