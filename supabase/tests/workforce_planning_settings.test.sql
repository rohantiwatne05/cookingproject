begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(10);

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values ('e5000000-0000-4000-8000-000000000001', 'planning-reviewer@example.test', now(),
  '{"account_type":"customer","full_name":"Planning Reviewer"}');

select is((select count(*)::integer from public.workforce_meal_windows), 3,
  'three forecast meal windows exist');
select is((select numeric_value from public.platform_settings
  where key = 'workforce_reserve_percentage'), 20::numeric,
  'initial reserve is twenty percent');
select ok(not has_table_privilege('authenticated', 'public.workforce_meal_windows', 'select'),
  'authenticated users cannot read admin planning settings directly');
select ok(not has_function_privilege('authenticated',
  'public.update_workforce_planning_settings(jsonb,integer,uuid)', 'execute'),
  'authenticated users cannot change planning settings directly');

set local role service_role;
select lives_ok($$ select public.update_workforce_planning_settings(
  '[{"id":"breakfast_lunch","start_minute":360,"end_minute":840},
    {"id":"evening_snacks","start_minute":840,"end_minute":1080},
    {"id":"dinner","start_minute":1080,"end_minute":1320}]',
  25, 'e5000000-0000-4000-8000-000000000001') $$,
  'service role can update adjacent meal windows and reserve');
select is((select numeric_value from public.platform_settings
  where key = 'workforce_reserve_percentage'), 25::numeric,
  'updated reserve is saved');
select throws_like($test$
  select public.update_workforce_planning_settings(
    '[{"id":"breakfast_lunch","start_minute":360,"end_minute":900},
      {"id":"evening_snacks","start_minute":899,"end_minute":1080},
      {"id":"dinner","start_minute":1080,"end_minute":1320}]',
    30, 'e5000000-0000-4000-8000-000000000001');
  set constraints all immediate;
$test$, '%conflicting key value violates exclusion constraint%',
  'overlapping windows are rejected');
select is((select numeric_value from public.platform_settings
  where key = 'workforce_reserve_percentage'), 25::numeric,
  'failed window update preserves the reserve');
select throws_ok($$ select public.update_workforce_planning_settings(
  '[]', 100, 'e5000000-0000-4000-8000-000000000001') $$,
  'P0001', 'Choose valid meal windows and reserve percentage',
  'invalid reserve and incomplete windows are rejected');
reset role;
select is((select end_minute from public.workforce_meal_windows where id = 'breakfast_lunch'), 840,
  'failed update preserves earlier meal windows');

select * from finish();
rollback;
