begin;

select plan(18);

select ok(
  not has_function_privilege('anon', 'public.calculate_rise_daily_workload(integer[],integer[],integer)', 'execute'),
  'anonymous users cannot calculate RISE daily workload'
);
select ok(
  has_function_privilege('authenticated', 'public.calculate_rise_daily_workload(integer[],integer[],integer)', 'execute'),
  'authenticated users can calculate RISE daily workload'
);

set local role authenticated;

select is(
  (select remaining_minutes from public.calculate_rise_daily_workload(array[]::integer[], array[]::integer[], 6)),
  480::bigint,
  'an empty day has all its capacity available'
);
select is(
  (select total_workload_minutes from public.calculate_rise_daily_workload(array[120], array[]::integer[], 6)),
  126::bigint,
  'a single visit includes its buffer but has no inter-visit travel'
);
select is(
  (select total_workload_minutes from public.calculate_rise_daily_workload(array[120,120,120], array[20,20], 6)),
  418::bigint,
  'all cooking, travel legs and visit buffers count toward the workload'
);
select is(
  (select buffer_minutes from public.calculate_rise_daily_workload(array[120,120,120], array[20,20], 6)),
  18::bigint,
  'a buffer is counted once for each visit'
);
select ok(
  (select within_capacity from public.calculate_rise_daily_workload(array[100,100,100,90], array[22,22,22], 6)),
  'exactly 480 minutes is permitted'
);
select is(
  (select remaining_minutes from public.calculate_rise_daily_workload(array[100,100,100,90], array[22,22,22], 6)),
  0::bigint,
  'exactly 480 minutes has no remaining capacity'
);
select ok(
  not (select within_capacity from public.calculate_rise_daily_workload(array[100,100,100,91], array[22,22,22], 6)),
  'a workload over 480 minutes is not within capacity'
);
select throws_ok(
  $$ select * from public.calculate_rise_daily_workload(null, array[]::integer[], 6) $$,
  'P0001', 'Provide a positive cooking duration for every visit',
  'unknown visits are not treated as an empty day'
);
select throws_ok(
  $$ select * from public.calculate_rise_daily_workload(array[120,null], array[20], 6) $$,
  'P0001', 'Provide a positive cooking duration for every visit',
  'a missing cooking duration is rejected'
);
select throws_ok(
  $$ select * from public.calculate_rise_daily_workload(array[0], array[]::integer[], 6) $$,
  'P0001', 'Provide a positive cooking duration for every visit',
  'a zero cooking duration is rejected'
);
select throws_ok(
  $$ select * from public.calculate_rise_daily_workload(array[120,90], null, 6) $$,
  'P0001', 'Provide a non-negative duration for every travel leg',
  'unknown travel is not treated as zero'
);
select throws_ok(
  $$ select * from public.calculate_rise_daily_workload(array[120,90], array[null]::integer[], 6) $$,
  'P0001', 'Provide a non-negative duration for every travel leg',
  'a missing travel leg is rejected'
);
select throws_ok(
  $$ select * from public.calculate_rise_daily_workload(array[120,90], array[-1], 6) $$,
  'P0001', 'Provide a non-negative duration for every travel leg',
  'a negative travel duration is rejected'
);
select throws_ok(
  $$ select * from public.calculate_rise_daily_workload(array[120,90], array[]::integer[], 6) $$,
  'P0001', 'Provide one travel duration between each pair of visits',
  'a missing inter-visit travel leg is rejected'
);
select throws_ok(
  $$ select * from public.calculate_rise_daily_workload(array[120], array[]::integer[], null) $$,
  'P0001', 'Provide a valid buffer duration per visit',
  'an unknown visit buffer is rejected'
);
select throws_ok(
  $$ select * from public.calculate_rise_daily_workload(array[2147483647,2147483647], array[20], 6) $$,
  'P0001', 'Daily workload values are too large',
  'arithmetic overflow is rejected explicitly'
);

select * from finish();
rollback;
