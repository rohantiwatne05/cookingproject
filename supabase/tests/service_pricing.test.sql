begin;

select plan(11);

select is(
  (select numeric_value from public.platform_settings where key = 'service_price_one_time_60_minutes'),
  119::numeric,
  'one-time 60-minute base price is seeded'
);
select is(
  (select numeric_value from public.platform_settings where key = 'service_price_weekly_60_minutes'),
  1680::numeric,
  'weekly 60-minute base price is seeded'
);
select is(
  (select numeric_value from public.platform_settings where key = 'service_price_monthly_60_minutes'),
  4799::numeric,
  'monthly 60-minute base price is seeded'
);
select ok(
  has_table_privilege(
    'service_role',
    'public.platform_settings',
    'INSERT'
  ),
  'service role can insert platform settings'
);
select ok(
  has_table_privilege(
    'service_role',
    'public.platform_settings',
    'UPDATE'
  ),
  'service role can update platform settings'
);
select ok(
  not has_table_privilege(
    'authenticated',
    'public.platform_settings',
    'INSERT'
  ),
  'authenticated users cannot insert platform settings'
);
select ok(
  not has_table_privilege(
    'anon',
    'public.platform_settings',
    'UPDATE'
  ),
  'anonymous users cannot update platform settings'
);

set local role service_role;

select lives_ok(
  $$ update public.platform_settings
     set numeric_value = 150
     where key = 'service_price_one_time_60_minutes' $$,
  'service role can update a service base price'
);
select is(
  (select numeric_value from public.platform_settings where key = 'service_price_one_time_60_minutes'),
  150::numeric,
  'one-time base price updates'
);
select is(
  (select numeric_value from public.platform_settings where key = 'service_price_weekly_60_minutes'),
  1680::numeric,
  'weekly base price remains unchanged'
);
select is(
  (select numeric_value from public.platform_settings where key = 'service_price_monthly_60_minutes'),
  4799::numeric,
  'monthly base price remains unchanged'
);

select * from finish();
rollback;
