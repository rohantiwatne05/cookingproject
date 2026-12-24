begin;

select plan(6);

select is(
  (select remaining_minutes from public.calculate_cook_daily_workload(360, 40, 20)),
  60::bigint,
  'cooking, travel and buffer all count toward capacity'
);
select is(
  (select remaining_minutes from public.calculate_cook_daily_workload(360, 80, 40)),
  0::bigint,
  'exactly 480 minutes leaves no remaining capacity'
);
select ok(
  (select within_capacity from public.calculate_cook_daily_workload(360, 80, 40)),
  'exactly 480 minutes is within capacity'
);
select ok(
  not (select within_capacity from public.calculate_cook_daily_workload(360, 80, 41)),
  'more than 480 minutes exceeds capacity'
);
select throws_ok(
  $$ select * from public.calculate_cook_daily_workload(360, null, 0) $$,
  'P0001', 'Workload minutes must be non-negative and specified',
  'unknown travel time is not treated as zero'
);
select throws_ok(
  $$ select * from public.calculate_cook_daily_workload(360, 30, -1) $$,
  'P0001', 'Workload minutes must be non-negative and specified',
  'negative minutes are rejected'
);

select * from finish();
rollback;
