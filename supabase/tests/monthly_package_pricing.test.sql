begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();
insert into auth.users (id, email, raw_user_meta_data)
values ('b1000000-0000-4000-8000-000000000001', 'package-admin@example.test', '{}');

select ok(not has_function_privilege('authenticated',
  'public.update_monthly_package_pricing(text,integer,integer,integer,boolean,integer,uuid)', 'execute'),
  'customers cannot change package pricing');
select ok(not has_table_privilege('service_role', 'public.monthly_package_pricing_audit', 'update'),
  'service role cannot edit pricing audit records');
select is((select price_paise from public.monthly_package_pricing where frequency = 'monthly_once'), 349900, 'once-daily default is ₹3499');
select is((select price_paise from public.monthly_package_pricing where frequency = 'monthly_twice'), 629900, 'twice-daily default is ₹6299');
select set_config('request.jwt.claim.sub','b1000000-0000-4000-8000-000000000001',true);
set local role authenticated;
select is((select price_paise from public.preview_monthly_package('2030-01-01', 'monthly_once', 2::smallint)), 349900, 'preview uses full once-daily price');
select is((select price_paise from public.preview_monthly_package('2030-01-01', 'monthly_twice', 2::smallint)), 629900, 'preview uses full twice-daily price');
select is((select round(price_paise::numeric / 100 / visit_count, 2)
  from public.preview_monthly_package('2030-01-01', 'monthly_once', 2::smallint)), 134.58::numeric,
  'once-daily per-visit equivalent rounds for display');
select is((select weekly_off_dates from public.preview_monthly_package('2030-01-01', 'monthly_once', 2::smallint)),
  array['2030-01-01','2030-01-08','2030-01-15','2030-01-22']::date[],
  'only the first four weekday occurrences are non-service dates');
select ok(array_position((select weekly_off_dates from public.preview_monthly_package('2030-01-01', 'monthly_once', 2::smallint)), '2030-01-29'::date) is null,
  'the fifth weekday remains a service day');
select is((select expiry_date from public.preview_monthly_package('2032-01-31', 'monthly_once', 7::smallint)),
  '2032-02-29'::date, 'the 30-day cycle includes leap day');
reset role;
set local role service_role;
select lives_ok($$ select public.update_monthly_package_pricing('monthly_once', 350001, 30, 26, true, 1,
  'b1000000-0000-4000-8000-000000000001') $$, 'an administrator can update once-daily pricing in paise');
select lives_ok($$ select public.update_monthly_package_pricing('monthly_twice', 630000, 30, 52, false, 1,
  'b1000000-0000-4000-8000-000000000001') $$, 'an administrator can update and disable twice-daily pricing independently');
select throws_ok($$ select public.update_monthly_package_pricing('monthly_once', 1, 30, 26, true, 1,
  'b1000000-0000-4000-8000-000000000001') $$, 'P0001', 'Package settings changed; refresh and try again', 'stale version cannot overwrite a change');
select throws_ok($$ select public.update_monthly_package_pricing('monthly_once', 0, 30, 26, true, 2,
  'b1000000-0000-4000-8000-000000000001') $$, 'P0001', 'Invalid monthly package settings', 'invalid price is rejected');
reset role;
select is((select count(*)::integer from public.monthly_package_pricing_audit), 2, 'successful changes have audit records');
select is((select (previous_value->>'price_paise')::integer from public.monthly_package_pricing_audit where frequency = 'monthly_once'),
  349900, 'audit preserves previous price');
select is((select (new_value->>'price_paise')::integer from public.monthly_package_pricing_audit where frequency = 'monthly_once'),
  350001, 'audit preserves new price');
set local role authenticated;
select throws_ok($$ select * from public.preview_monthly_package('2030-01-01', 'monthly_twice', 2::smallint) $$,
  'P0001', 'Monthly package is unavailable', 'disabled packages cannot be previewed');
select is((select price_paise from public.preview_monthly_package('2030-01-01', 'monthly_once', 2::smallint)),
  350001, 'updated price applies to new previews');
select * from finish();
rollback;
