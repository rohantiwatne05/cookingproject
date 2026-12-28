begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(14);

insert into public.service_areas (id, name, city, state, is_active)
values
  ('e4000000-0000-4000-8000-000000000001', 'Primary test one', 'Pune', 'Maharashtra', true),
  ('e4000000-0000-4000-8000-000000000002', 'Primary test two', 'Pune', 'Maharashtra', true),
  ('e4000000-0000-4000-8000-000000000003', 'Primary test inactive', 'Pune', 'Maharashtra', false);

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values
  ('e4000000-0000-4000-8000-000000000004', 'primary-test@example.test', now(),
   '{"account_type":"cook","full_name":"Primary Test Cook","phone":"+919876543210","supported_cuisines":["North Indian"],"service_postal_codes":["444444"],"available_weekdays":[1,2,3,4,5],"available_from":"08:00","available_to":"18:00"}'),
  ('e4000000-0000-4000-8000-000000000005', 'primary-reviewer@example.test', now(),
   '{"account_type":"customer","full_name":"Primary Reviewer"}');

select public.review_cook_application(
  'e4000000-0000-4000-8000-000000000004', 'approve',
  'e4000000-0000-4000-8000-000000000005', null
);
insert into public.customer_addresses
  (id, user_id, label, address_line_1, city, state, postal_code)
values
  ('e4000000-0000-4000-8000-000000000006',
   'e4000000-0000-4000-8000-000000000005',
   'Home', '123 Test Road', 'Pune', 'Maharashtra', '411014');
insert into public.customer_bookings
  (id, customer_id, address_id, cook_id, cook_name, cuisine,
   schedule_type, service_date, start_time, end_time, assignment_mode)
values
  ('e4000000-0000-4000-8000-000000000007',
   'e4000000-0000-4000-8000-000000000005',
   'e4000000-0000-4000-8000-000000000006',
   'e4000000-0000-4000-8000-000000000004',
   'Primary Test Cook', 'North Indian', 'one_time', '2030-01-02',
   '09:00', '10:00', 'choose');
select is((select primary_service_area_id from public.cook_profiles
  where id = 'e4000000-0000-4000-8000-000000000004'), null::uuid,
  'legacy cooks are not assigned an arbitrary primary locality');
select ok(not has_function_privilege('authenticated',
  'public.admin_set_cook_localities(uuid,uuid[],uuid)', 'execute'),
  'authenticated users cannot invoke the admin assignment function');
select ok(not has_function_privilege('anon',
  'public.update_cook_localities(uuid[],uuid)', 'execute'),
  'anonymous users cannot update locality coverage');

select set_config('request.jwt.claim.sub', 'e4000000-0000-4000-8000-000000000004', true);
set local role authenticated;
select lives_ok($$ select public.update_cook_localities(array[
  'e4000000-0000-4000-8000-000000000001'::uuid,
  'e4000000-0000-4000-8000-000000000002'::uuid
], 'e4000000-0000-4000-8000-000000000001'::uuid) $$,
  'active cook can save primary and secondary localities');
select is((select primary_service_area_id from public.cook_profiles
  where id = 'e4000000-0000-4000-8000-000000000004'),
  'e4000000-0000-4000-8000-000000000001'::uuid,
  'primary locality is saved');
select throws_ok($$ select public.update_cook_localities(array[
  'e4000000-0000-4000-8000-000000000001'::uuid
], 'e4000000-0000-4000-8000-000000000002'::uuid) $$,
  'P0001', 'Choose valid, unique localities and a primary locality',
  'primary must be in selected coverage');
select throws_ok($$ select public.update_cook_localities(array[
  'e4000000-0000-4000-8000-000000000001'::uuid,
  'e4000000-0000-4000-8000-000000000001'::uuid
], 'e4000000-0000-4000-8000-000000000001'::uuid) $$,
  'P0001', 'Choose valid, unique localities and a primary locality',
  'duplicate coverage is rejected');
select throws_ok($$ select public.update_cook_localities(array[
  'e4000000-0000-4000-8000-000000000003'::uuid
], 'e4000000-0000-4000-8000-000000000003'::uuid) $$,
  'P0001', 'Choose active localities', 'inactive locality is rejected');
select is((select count(*)::integer from public.cook_service_areas), 2,
  'failed updates preserve prior coverage');
select lives_ok($$ select public.update_cook_localities(array[
  'e4000000-0000-4000-8000-000000000002'::uuid
], 'e4000000-0000-4000-8000-000000000002'::uuid) $$,
  'changing primary replaces coverage atomically');
reset role;
set local role service_role;
select lives_ok($$ select public.admin_set_cook_localities(
  'e4000000-0000-4000-8000-000000000004'::uuid,
  array['e4000000-0000-4000-8000-000000000001'::uuid],
  'e4000000-0000-4000-8000-000000000001'::uuid) $$,
  'service role can reconcile cook localities');
reset role;
select is((select primary_service_area_id from public.cook_profiles
  where id = 'e4000000-0000-4000-8000-000000000004'),
  'e4000000-0000-4000-8000-000000000001'::uuid,
  'admin assignment sets primary');
select is((select count(*)::integer from public.customer_bookings
  where id = 'e4000000-0000-4000-8000-000000000007' and status = 'confirmed'), 1,
  'locality updates preserve confirmed bookings');
select throws_like($test$
  update public.cook_profiles
  set primary_service_area_id = 'e4000000-0000-4000-8000-000000000002'
  where id = 'e4000000-0000-4000-8000-000000000004';
  set constraints cook_primary_locality_in_coverage immediate;
$test$, '%violates foreign key constraint%',
  'database rejects a primary outside cook coverage');

select * from finish();
rollback;
