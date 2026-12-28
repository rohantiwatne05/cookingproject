begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(19);

select ok(exists (
  select 1 from public.service_areas
  where lower(btrim(name)) = 'kharadi'
    and lower(btrim(city)) = 'pune' and lower(btrim(state)) = 'maharashtra'
    and postal_codes @> array['411014'] and is_active
), 'verified Kharadi locality is available');
select ok(exists (
  select 1 from public.service_areas
  where lower(btrim(name)) = 'keshav nagar, mundhwa'
    and lower(btrim(city)) = 'pune' and lower(btrim(state)) = 'maharashtra'
    and postal_codes @> array['411036'] and is_active
), 'verified Keshav Nagar locality is available');
select ok(exists (
  select 1 from public.service_areas
  where lower(btrim(name)) = 'magarpatta city, hadapsar'
    and lower(btrim(city)) = 'pune' and lower(btrim(state)) = 'maharashtra'
    and postal_codes @> array['411028'] and is_active
), 'verified Magarpatta locality is available');

insert into public.service_areas (id, name, city, state, is_active)
values
  ('e3000000-0000-4000-8000-000000000001', 'Locality test one', 'Pune', 'Maharashtra', true),
  ('e3000000-0000-4000-8000-000000000002', 'Locality test two', 'Pune', 'Maharashtra', true),
  ('e3000000-0000-4000-8000-000000000003', 'Inactive locality test', 'Pune', 'Maharashtra', false);

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values
  ('e3000000-0000-4000-8000-000000000004', 'locality-cook-one@example.test', now(),
   '{"account_type":"cook","full_name":"Locality Cook One","phone":"+919876543210","supported_cuisines":["North Indian"],"service_postal_codes":["444444"],"available_weekdays":[1,2,3,4,5],"available_from":"08:00","available_to":"18:00"}'),
  ('e3000000-0000-4000-8000-000000000005', 'locality-cook-two@example.test', now(),
   '{"account_type":"cook","full_name":"Locality Cook Two","phone":"+919876543211","supported_cuisines":["North Indian"],"service_postal_codes":["444444"],"available_weekdays":[1,2,3,4,5],"available_from":"08:00","available_to":"18:00"}'),
  ('e3000000-0000-4000-8000-000000000006', 'locality-customer@example.test', now(),
   '{"account_type":"customer","full_name":"Locality Customer"}');

select public.review_cook_application(
  'e3000000-0000-4000-8000-000000000004', 'approve',
  'e3000000-0000-4000-8000-000000000006', null
);
select public.review_cook_application(
  'e3000000-0000-4000-8000-000000000005', 'approve',
  'e3000000-0000-4000-8000-000000000006', null
);

select ok(not has_table_privilege('authenticated', 'public.cook_service_areas', 'insert'),
  'authenticated users cannot directly insert coverage');
select ok(not has_function_privilege('anon', 'public.update_cook_service_areas(uuid[])', 'execute'),
  'anonymous users cannot update coverage');

select set_config('request.jwt.claim.sub', 'e3000000-0000-4000-8000-000000000004', true);
set local role authenticated;
select lives_ok($$ select public.update_cook_service_areas(array[
  'e3000000-0000-4000-8000-000000000001'::uuid,
  'e3000000-0000-4000-8000-000000000002'::uuid
]) $$, 'an active cook can select multiple areas');
select is((select count(*)::integer from public.cook_service_areas), 2,
  'selected areas are saved');
select throws_ok($$ select public.update_cook_service_areas(array[
  'e3000000-0000-4000-8000-000000000001'::uuid,
  'e3000000-0000-4000-8000-000000000001'::uuid
]) $$, 'P0001', 'Choose valid, unique service areas', 'duplicate selections are rejected');
select throws_ok($$ select public.update_cook_service_areas(array[
  'e3000000-0000-4000-8000-000000000003'::uuid
]) $$, 'P0001', 'Choose active service areas', 'inactive areas are rejected');
select throws_ok($$ select public.update_cook_service_areas(array[null::uuid]) $$,
  'P0001', 'Choose valid, unique service areas', 'null selections are rejected');
select is((select count(*)::integer from public.cook_service_areas), 2,
  'a failed replacement preserves existing selections');

select set_config('request.jwt.claim.sub', 'e3000000-0000-4000-8000-000000000005', true);
select is((select count(*)::integer from public.cook_service_areas), 0,
  'another cook cannot read the first cook coverage');
select lives_ok($$ select public.update_cook_service_areas(array[
  'e3000000-0000-4000-8000-000000000001'::uuid
]) $$, 'another active cook can select their own coverage');
select is((select count(*)::integer from public.cook_service_areas), 1,
  'the second cook sees only their own coverage');

select set_config('request.jwt.claim.sub', 'e3000000-0000-4000-8000-000000000006', true);
select throws_ok($$ select public.update_cook_service_areas(array[
  'e3000000-0000-4000-8000-000000000001'::uuid
]) $$, 'P0001', 'Active cook profile not found', 'customers cannot create cook coverage');

select set_config('request.jwt.claim.sub', 'e3000000-0000-4000-8000-000000000004', true);
select lives_ok($$ select public.update_cook_service_areas(array[]::uuid[]) $$,
  'a cook can clear their selections');
select is((select count(*)::integer from public.cook_service_areas), 0,
  'clearing removes only the cook own selections');
reset role;
select is((select count(*)::integer from public.cook_service_areas), 1,
  'clearing coverage does not change another cook');
update public.cook_profiles set is_active = false
where id = 'e3000000-0000-4000-8000-000000000005';
select set_config('request.jwt.claim.sub', 'e3000000-0000-4000-8000-000000000005', true);
set local role authenticated;
select throws_ok($$ select public.update_cook_service_areas(array[]::uuid[]) $$,
  'P0001', 'Active cook profile not found', 'inactive cooks cannot change coverage');

reset role;
select * from finish();
rollback;
