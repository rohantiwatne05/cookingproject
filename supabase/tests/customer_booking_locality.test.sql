begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(19);

insert into auth.users (id, email, raw_user_meta_data)
values
  ('e8000000-0000-4000-8000-000000000001', 'locality-customer@example.test',
   '{"account_type":"customer","full_name":"Locality Customer"}'),
  ('e8000000-0000-4000-8000-000000000002', 'locality-other@example.test',
   '{"account_type":"customer","full_name":"Other Customer"}');

insert into public.service_areas (id, name, city, state, postal_codes, is_active)
values
  ('e8000000-0000-4000-8000-000000000003', 'Locality Test A', 'Pune', 'Maharashtra', array['454546'], true),
  ('e8000000-0000-4000-8000-000000000004', 'Locality Test B', 'Pune', 'Maharashtra', array['454546'], true),
  ('e8000000-0000-4000-8000-000000000005', 'Locality Test Other', 'Pune', 'Maharashtra', array['454547'], true);

insert into public.customer_addresses
  (id, user_id, label, address_line_1, city, state, postal_code)
values ('e8000000-0000-4000-8000-000000000006',
  'e8000000-0000-4000-8000-000000000001', 'Home', '1 Test Street',
  'Pune', 'Maharashtra', '454546');

insert into public.cook_profiles
  (id, display_name, supported_cuisines, can_cook_non_veg, service_postal_codes,
   available_weekdays, available_from, available_to, evening_available_from,
   evening_available_to, is_active)
values ('e8000000-0000-4000-8000-000000000007', 'Locality Cook',
  array['North Indian'], true, array['454546'], array[1,2,3,4,5,6,7]::smallint[],
  '08:00', '12:00', '16:00', '20:00', true);
insert into public.cook_profiles
  (display_name, supported_cuisines, can_cook_non_veg, service_postal_codes,
   available_weekdays, available_from, available_to, is_active)
select 'Locality Helper ' || n, array['North Indian'], n <= 2, array['454546'],
  array[1,2,3,4,5,6,7]::smallint[], '08:00', '18:00', true
from generate_series(1, 10) n;

insert into public.cook_service_areas (cook_id, service_area_id)
values ('e8000000-0000-4000-8000-000000000007', 'e8000000-0000-4000-8000-000000000003');
update public.cook_profiles
set primary_service_area_id = 'e8000000-0000-4000-8000-000000000003'
where id = 'e8000000-0000-4000-8000-000000000007';

insert into public.cook_documents (cook_id, kind, object_path, status)
select 'e8000000-0000-4000-8000-000000000007', kind,
  'locality-fixture/' || kind, 'approved'
from unnest(array['identity','address','police','photo']) kind;

select set_config('request.jwt.claim.sub', 'e8000000-0000-4000-8000-000000000001', true);
set local role authenticated;

select throws_ok($$ select * from public.find_available_cooks(
  'e8000000-0000-4000-8000-000000000006', null, 'one_time',
  (now() at time zone 'Asia/Kolkata')::date + 5, null, null, '08:00', '09:30'
) $$, 'P0001', 'Choose an active locality for this address before booking',
  'a legacy address without a locality cannot search for a new booking');

select throws_ok($$ update public.customer_addresses
  set service_area_id = 'e8000000-0000-4000-8000-000000000005'
  where id = 'e8000000-0000-4000-8000-000000000006' $$,
  'P0001', 'Choose an active locality matching this address',
  'a locality with a different PIN cannot be selected');

update public.customer_addresses set service_area_id = 'e8000000-0000-4000-8000-000000000003'
where id = 'e8000000-0000-4000-8000-000000000006';
select throws_ok($$ update public.customer_addresses set city = 'Mumbai'
  where id = 'e8000000-0000-4000-8000-000000000006' $$,
  'P0001', 'Choose an active locality matching this address',
  'address changes cannot leave a locality attached to the wrong city');
select is((select count(*)::integer from public.find_available_cooks(
  'e8000000-0000-4000-8000-000000000006', null, 'one_time',
  (now() at time zone 'Asia/Kolkata')::date + 5, null, null, '08:00', '09:30'
)), 1, 'a primary locality matches a 90-minute booking');

reset role;
update public.cook_profiles set primary_service_area_id = null
where id = 'e8000000-0000-4000-8000-000000000007';
set local role authenticated;
select is((select count(*)::integer from public.find_available_cooks(
  'e8000000-0000-4000-8000-000000000006', null, 'one_time',
  (now() at time zone 'Asia/Kolkata')::date + 5, null, null, '08:00', '09:30'
)), 0, 'coverage without a primary locality is not sufficient');
reset role;
update public.cook_profiles set primary_service_area_id = 'e8000000-0000-4000-8000-000000000003'
where id = 'e8000000-0000-4000-8000-000000000007';
set local role authenticated;

update public.customer_addresses set service_area_id = 'e8000000-0000-4000-8000-000000000004'
where id = 'e8000000-0000-4000-8000-000000000006';
select is((select count(*)::integer from public.find_available_cooks(
  'e8000000-0000-4000-8000-000000000006', null, 'one_time',
  (now() at time zone 'Asia/Kolkata')::date + 5, null, null, '08:00', '10:00'
)), 0, 'matching PIN alone does not grant coverage of a different locality');
select throws_ok($$ select public.create_customer_booking_with_menu_and_party_size(
  'e8000000-0000-4000-8000-000000000006', 'one_time',
  (now() at time zone 'Asia/Kolkata')::date + 5, null, null, '08:00',
  'choose', 'e8000000-0000-4000-8000-000000000007',
  array[]::uuid[], array[]::uuid[], 1::smallint
) $$, 'P0001', 'The selected cook is no longer available',
  'booking creation enforces the same locality check');
select throws_ok($$ select public.create_customer_booking_with_menu_and_party_size(
  'e8000000-0000-4000-8000-000000000006', 'one_time',
  (now() at time zone 'Asia/Kolkata')::date + 5, null, null, '08:00',
  'auto', null, array[]::uuid[], array[]::uuid[], 1::smallint
) $$, 'P0001', 'No cook is available for the selected address and timing',
  'automatic assignment cannot bypass locality coverage');

reset role;
insert into public.cook_service_areas (cook_id, service_area_id)
values ('e8000000-0000-4000-8000-000000000007', 'e8000000-0000-4000-8000-000000000004');
set local role authenticated;
select is((select count(*)::integer from public.find_available_cooks(
  'e8000000-0000-4000-8000-000000000006', null, 'one_time',
  (now() at time zone 'Asia/Kolkata')::date + 5, null, null, '08:00', '10:00'
)), 1, 'a permitted secondary locality matches a 120-minute booking');

create temporary table locality_booking as
select public.create_customer_booking_with_menu_and_party_size(
  'e8000000-0000-4000-8000-000000000006', 'one_time',
  (now() at time zone 'Asia/Kolkata')::date + 5, null, null, '08:00',
  'choose', 'e8000000-0000-4000-8000-000000000007',
  array[]::uuid[], array[]::uuid[], 1::smallint
) as id;
select is((select count(*)::integer from locality_booking), 1,
  'booking succeeds in the permitted secondary locality');
select is((select count(*)::integer from public.find_available_cooks(
  'e8000000-0000-4000-8000-000000000006', null, 'one_time',
  (now() at time zone 'Asia/Kolkata')::date + 5, null, null, '08:30', '10:00'
)), 0, 'a confirmed overlapping booking still blocks the full duration');

reset role;
delete from public.cook_service_areas
where cook_id = 'e8000000-0000-4000-8000-000000000007'
  and service_area_id = 'e8000000-0000-4000-8000-000000000004';
set local role authenticated;
select throws_ok($$ select public.reschedule_customer_booking(
  (select id from locality_booking), 'one_time',
  (now() at time zone 'Asia/Kolkata')::date + 6, null, null, '08:00', 'keep', null
) $$, 'P0001', 'The selected cook is no longer available',
  'rescheduling cannot bypass locality coverage');
select is((select start_time from public.customer_bookings
  where id = (select id from locality_booking)), '08:00'::time,
  'a failed locality recheck does not change the confirmed booking');
reset role;
insert into public.cook_service_areas (cook_id, service_area_id)
values ('e8000000-0000-4000-8000-000000000007', 'e8000000-0000-4000-8000-000000000004');
update public.service_areas set is_active = false
where id = 'e8000000-0000-4000-8000-000000000003';
set local role authenticated;
select is((select count(*)::integer from public.find_available_cooks(
  'e8000000-0000-4000-8000-000000000006', null, 'one_time',
  (now() at time zone 'Asia/Kolkata')::date + 5, null, null, '10:00', '11:00'
)), 0, 'an inactive primary locality makes a cook ineligible');
select is((select count(*)::integer from public.customer_bookings
  where id = (select id from locality_booking) and status = 'confirmed'), 1,
  'existing confirmed bookings are retained');

reset role;
update public.service_areas set is_active = false
where id = 'e8000000-0000-4000-8000-000000000004';
set local role authenticated;
select throws_ok($$ select * from public.find_available_cooks(
  'e8000000-0000-4000-8000-000000000006', null, 'one_time',
  (now() at time zone 'Asia/Kolkata')::date + 5, null, null, '10:00', '11:00'
) $$, 'P0001', 'Choose an active locality for this address before booking',
  'an inactive customer locality requires reconciliation');
select lives_ok($$ update public.customer_addresses set label = 'Updated home'
  where id = 'e8000000-0000-4000-8000-000000000006' $$,
  'an inactive locality does not prevent editing unrelated address fields');

select set_config('request.jwt.claim.sub', 'e8000000-0000-4000-8000-000000000002', true);
with updated as (
  update public.customer_addresses set service_area_id = null
  where id = 'e8000000-0000-4000-8000-000000000006' returning 1
)
select is(count(*)::integer, 0, 'another customer cannot change this address') from updated;
select throws_ok($$ select * from public.find_available_cooks(
  'e8000000-0000-4000-8000-000000000006', null, 'one_time',
  (now() at time zone 'Asia/Kolkata')::date + 5, null, null, '10:00', '11:00'
) $$, 'P0001', 'Customer address not found', 'another customer cannot search using this address');

select * from finish();
rollback;
