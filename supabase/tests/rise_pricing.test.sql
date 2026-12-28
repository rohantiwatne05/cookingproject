begin;

select plan(13);

delete from public.platform_settings
where key in (
  'rise_rate_one_time',
  'rise_rate_weekly_once',
  'rise_rate_weekly_twice',
  'rise_rate_monthly_once',
  'rise_rate_monthly_twice'
);

select ok(
  not has_function_privilege('anon', 'public.calculate_rise_cooking_price(text,integer)', 'execute'),
  'anonymous users cannot calculate RISE prices'
);
set local role authenticated;
select throws_like(
  $$ insert into public.platform_settings (key, numeric_value, description)
     values ('rise_rate_one_time', 100, 'Unauthorized') $$,
  '%row-level security%',
  'customers cannot create hourly rates'
);
reset role;
select is(
  (select status from public.calculate_rise_cooking_price('weekly_once', 90)),
  'rate_not_configured',
  'an unset hourly rate is reported explicitly'
);
select is(
  (select price_rupees from public.calculate_rise_cooking_price('weekly_once', 90)),
  null::numeric,
  'an unset hourly rate does not produce a price'
);
select throws_ok(
  $$ select * from public.calculate_rise_cooking_price('unknown', 60) $$,
  'P0001', 'Choose a valid plan and cooking duration',
  'unknown plans are rejected'
);
select throws_ok(
  $$ select * from public.calculate_rise_cooking_price('one_time', 0) $$,
  'P0001', 'Choose a valid plan and cooking duration',
  'zero cooking duration is rejected'
);

set local role service_role;

insert into public.platform_settings (key, numeric_value, description)
values ('rise_rate_weekly_once', 120, 'Test rate');

select is(
  (select price_rupees from public.calculate_rise_cooking_price('weekly_once', 90)),
  180::numeric,
  'price uses total cooking minutes and the plan hourly rate'
);
select is(
  (select hourly_rate from public.calculate_rise_cooking_price('weekly_once', 90)),
  120::numeric,
  'the quote reports the rate used'
);
select is(
  (select status from public.calculate_rise_cooking_price('weekly_twice', 90)),
  'rate_not_configured',
  'one plan does not inherit another plan rate'
);

update public.platform_settings
set numeric_value = 119
where key = 'rise_rate_weekly_once';

select is(
  (select price_rupees from public.calculate_rise_cooking_price('weekly_once', 90)),
  179::numeric,
  'the total price rounds to the nearest whole rupee'
);
select is(
  (select hourly_rate from public.calculate_rise_cooking_price('weekly_once', 90)),
  119::numeric,
  'new calculations use an updated rate'
);
select throws_like(
  $$ update public.platform_settings
     set numeric_value = 0 where key = 'rise_rate_weekly_once' $$,
  '%violates check constraint%',
  'invalid rates cannot be saved'
);

insert into public.platform_settings (key, numeric_value, description)
values
  ('rise_rate_one_time', 101, 'Test rate'),
  ('rise_rate_weekly_twice', 102, 'Test rate'),
  ('rise_rate_monthly_once', 103, 'Test rate'),
  ('rise_rate_monthly_twice', 104, 'Test rate');

select results_eq(
  $$ select plan.name, quote.hourly_rate
     from (values
       ('one_time'), ('weekly_once'), ('weekly_twice'),
       ('monthly_once'), ('monthly_twice')
     ) as plan(name)
     cross join lateral public.calculate_rise_cooking_price(plan.name, 60) as quote
     order by plan.name $$,
  $$ values
       ('monthly_once'::text, 103::numeric),
       ('monthly_twice'::text, 104::numeric),
       ('one_time'::text, 101::numeric),
       ('weekly_once'::text, 119::numeric),
       ('weekly_twice'::text, 102::numeric) $$,
  'each plan uses its own configured hourly rate'
);

select * from finish();
rollback;
