begin;

select plan(28);

select ok(
  not has_function_privilege('anon', 'public.calculate_rise_subscription_period(date,text,integer)', 'execute'),
  'anonymous users cannot calculate subscription periods'
);
select ok(
  has_function_privilege('authenticated', 'public.calculate_rise_subscription_period(date,text,integer)', 'execute'),
  'authenticated users can calculate subscription periods'
);
select ok(
  not has_function_privilege('anon', 'public.calculate_rise_subscription_visit_dates(date,text,integer,integer)', 'execute'),
  'anonymous users cannot generate subscription dates'
);
select ok(
  has_function_privilege('authenticated', 'public.calculate_rise_subscription_visit_dates(date,text,integer,integer)', 'execute'),
  'authenticated users can generate subscription dates'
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
select is(
  (select array_agg(service_date order by service_date)
   from public.calculate_rise_subscription_visit_dates('2030-01-03', 'weekly', 0, 7)),
  array['2030-01-03', '2030-01-04', '2030-01-05', '2030-01-07', '2030-01-08', '2030-01-09']::date[],
  'a weekly period produces six working dates and excludes the weekly off'
);
select is(
  (select array_agg(service_date order by service_date)
   from public.calculate_rise_subscription_visit_dates('2030-01-06', 'weekly', 0, 7)),
  array['2030-01-07', '2030-01-08', '2030-01-09', '2030-01-10', '2030-01-11', '2030-01-12']::date[],
  'the first day is omitted when it is the weekly off'
);
select is(
  (select min(service_date)
   from public.calculate_rise_subscription_visit_dates('2030-01-03', 'weekly', 1, 7)),
  '2030-01-10'::date,
  'weekly renewal starts in the next period'
);
select is(
  (select count(*)
   from public.calculate_rise_subscription_visit_dates('2032-01-31', 'monthly', 0, 7)),
  25::bigint,
  'a leap-year monthly period excludes its four Sundays'
);
select is(
  (select max(service_date)
   from public.calculate_rise_subscription_visit_dates('2032-01-31', 'monthly', 0, 7)),
  '2032-02-28'::date,
  'the clamped monthly renewal date is excluded from the preceding period'
);
select is(
  (select min(service_date)
   from public.calculate_rise_subscription_visit_dates('2032-01-31', 'monthly', 1, 7)),
  '2032-03-01'::date,
  'a renewal beginning on the weekly off starts visits on the next working day'
);
select throws_ok(
  $$ select * from public.calculate_rise_subscription_visit_dates('2030-01-03', 'weekly', 0, 0) $$,
  'P0001', 'Choose a weekly off from Monday (1) to Sunday (7)',
  'invalid weekly off values are rejected'
);
select throws_ok(
  $$ select * from public.calculate_rise_subscription_visit_dates('2030-01-03', 'weekly', 0, null) $$,
  'P0001', 'Choose a weekly off from Monday (1) to Sunday (7)',
  'a missing weekly off is not silently assigned'
);
select throws_ok(
  $$ select * from public.calculate_rise_subscription_visit_dates('2030-01-03', 'one_time', 0, 7) $$,
  'P0001', 'Choose a valid subscription start, frequency and period',
  'the existing subscription-period validation is enforced'
);
select is(
  (select max(service_date)
   from public.calculate_rise_subscription_visit_dates('2031-01-31', 'monthly', 0, 7)),
  '2031-02-27'::date,
  'a non-leap monthly period ends before its clamped renewal date'
);
select is(
  (select min(service_date)
   from public.calculate_rise_subscription_visit_dates('2031-01-31', 'monthly', 1, 7)),
  '2031-02-28'::date,
  'the clamped renewal date belongs to the next period'
);
select throws_ok(
  $$ select * from public.calculate_rise_subscription_visit_dates(null, 'weekly', 0, 7) $$,
  'P0001', 'Choose a valid subscription start, frequency and period',
  'a missing subscription start is rejected'
);

reset role;
set local role authenticated;
select is(
  (select count(*)
   from public.calculate_rise_subscription_visit_dates('2030-01-03', 'weekly', 0, 7)),
  6::bigint,
  'an authenticated user can calculate dates using the period helper'
);

select * from finish();
rollback;
