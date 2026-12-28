begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();
select set_config('request.jwt.claim.sub','c1000000-0000-4000-8000-000000000001',true);
set local role authenticated;

select is((select count(*)::integer from public.preview_monthly_package_occurrences(
  '2030-01-01', 'monthly_once', 2::smallint, array['09:15'::time], array[60]::smallint[])),
  26, 'once-daily produces 26 proposed occurrences');
select is((select count(*)::integer from public.preview_monthly_package_occurrences(
  '2030-01-01', 'monthly_twice', 2::smallint, array['09:15'::time, '18:30'::time], array[60,90]::smallint[])),
  52, 'twice-daily produces 52 proposed occurrences');
select is((select count(distinct service_date)::integer from public.preview_monthly_package_occurrences(
  '2030-01-01', 'monthly_twice', 2::smallint, array['09:15'::time, '18:30'::time], array[60,90]::smallint[])),
  26, 'two visits are independently represented for each service day');
select is((select start_time from public.preview_monthly_package_occurrences(
  '2030-01-01', 'monthly_twice', 2::smallint, array['09:15'::time, '18:30'::time], array[60,90]::smallint[])
  where service_date = '2030-01-02' and visit_slot = 2), '18:30'::time,
  'the second visit keeps its selected time');
select is((select end_time from public.preview_monthly_package_occurrences(
  '2030-01-01', 'monthly_twice', 2::smallint, array['09:15'::time, '18:30'::time], array[60,90]::smallint[])
  where service_date = '2030-01-02' and visit_slot = 2), '20:00'::time,
  'each visit keeps its own duration');
select is((select count(*)::integer from public.preview_monthly_package_occurrences(
  '2030-01-01', 'monthly_twice', 2::smallint, array['09:15'::time, '18:30'::time], array[60,90]::smallint[])
  where service_date in ('2030-01-01','2030-01-08','2030-01-15','2030-01-22')),
  0, 'both visits are absent on the four weekly-off dates');
select is((select count(*)::integer from public.preview_monthly_package_occurrences(
  '2030-01-01', 'monthly_twice', 2::smallint, array['09:15'::time, '18:30'::time], array[60,90]::smallint[])
  where service_date = '2030-01-29'), 2, 'the fifth weekly-off weekday remains a service day');
select is((select max(service_date) from public.preview_monthly_package_occurrences(
  '2032-01-31', 'monthly_once', 1::smallint, array['09:15'::time], array[60]::smallint[])),
  '2032-02-29'::date, 'the cycle ends on day 30 even across leap day');
select throws_ok($$ select * from public.preview_monthly_package_occurrences(
  '2030-01-01', 'monthly_twice', 2::smallint, array['09:15'::time, '09:15'::time], array[60,60]::smallint[]) $$,
  'P0001', 'Visits for the same booking cannot overlap', 'overlapping visits are rejected');
select throws_ok($$ select * from public.preview_monthly_package_occurrences(
  '2030-01-01', 'monthly_twice', 2::smallint, array['10:00'::time, '09:30'::time], array[60,60]::smallint[]) $$,
  'P0001', 'Visits for the same booking cannot overlap', 'overlap is rejected regardless of slot order');
select is((select count(*)::integer from public.preview_monthly_package_occurrences(
  '2030-01-01', 'monthly_twice', 2::smallint, array['09:00'::time, '10:00'::time], array[60,60]::smallint[])),
  52, 'adjacent visits do not overlap');
select throws_ok($$ select * from public.preview_monthly_package_occurrences(
  '2030-01-01', 'monthly_twice', 2::smallint, array['09:15'::time], array[60]::smallint[]) $$,
  'P0001', 'Choose a start time and duration for each visit', 'both slots require a time and duration');
select throws_ok($$ select * from public.preview_monthly_package_occurrences(
  '2030-01-01', 'monthly_once', 2::smallint, array['23:00'::time], array[60]::smallint[]) $$,
  'P0001', 'A visit cannot end at or after midnight', 'visits cannot wrap past midnight');
select throws_ok($$ select * from public.preview_monthly_package_occurrences(
  '2030-01-01', 'monthly_once', 2::smallint, array['09:15'::time], array[105]::smallint[]) $$,
  'P0001', 'Selected service duration is not available', 'disabled optional duration is rejected');
reset role;
update public.service_duration_options set enabled = true where minutes = 105;
set local role authenticated;
select is((select duration_minutes from public.preview_monthly_package_occurrences(
  '2030-01-01', 'monthly_once', 2::smallint, array['09:15'::time], array[105]::smallint[]) limit 1),
  105, 'an enabled optional duration is available');
reset role;
update public.monthly_package_pricing set visit_count = 25 where frequency = 'monthly_once';
set local role authenticated;
select throws_ok($$ select * from public.preview_monthly_package_occurrences(
  '2030-01-01', 'monthly_once', 2::smallint, array['09:15'::time], array[60]::smallint[]) $$,
  'P0001', 'Monthly package scheduling is not configured', 'unsupported package settings cannot produce an occurrence plan');
reset role;
select * from finish();
rollback;
