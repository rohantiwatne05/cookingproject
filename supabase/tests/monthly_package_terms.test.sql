begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

select ok(not has_function_privilege('anon',
  'public.calculate_monthly_package_terms(date,text,smallint)', 'execute'),
  'anonymous users cannot calculate package terms');
select ok(not has_function_privilege('authenticated',
  'public.calculate_monthly_package_terms(date,text,smallint)', 'execute'),
  'obsolete calendar preview is not externally executable');
select is((select expiry_date from public.calculate_monthly_package_terms('2032-01-31', 'monthly_once', 7::smallint)),
  '2032-02-29'::date, 'the 30-day cycle includes leap day and expires on day 30');
select is((select included_visits from public.calculate_monthly_package_terms('2030-01-01', 'monthly_once', 1::smallint)),
  26, 'once-daily includes 26 visits');
select is((select included_visits from public.calculate_monthly_package_terms('2030-01-01', 'monthly_twice', 1::smallint)),
  52, 'twice-daily includes 52 visits');
select is((select weekly_off_days from public.calculate_monthly_package_terms('2030-01-01', 'monthly_once', 1::smallint)),
  4, 'four-off-day cycle is counted correctly');
select is((select eligible_service_days from public.calculate_monthly_package_terms('2030-01-01', 'monthly_once', 2::smallint)),
  25, 'five-off-day cycle has 25 eligible service days');
select is((select calendar_matches_entitlement from public.calculate_monthly_package_terms('2030-01-01', 'monthly_twice', 2::smallint)),
  false, 'a fifth weekly off is explicitly identified as a conflict');
select is((select calendar_matches_entitlement from public.calculate_monthly_package_terms('2030-01-01', 'monthly_twice', 1::smallint)),
  true, 'four weekly offs yield 26 eligible service days');
select throws_ok($$ select * from public.calculate_monthly_package_terms('2030-01-01', 'monthly_once', 0::smallint) $$,
  'P0001', 'Choose a valid package start, frequency and weekly off', 'invalid weekday rejected');
select throws_ok($$ select * from public.calculate_monthly_package_terms('2030-01-01', 'weekly', 1::smallint) $$,
  'P0001', 'Choose a valid package start, frequency and weekly off', 'invalid package rejected');
select * from finish();
rollback;
