begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(22);

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values
  ('e2000000-0000-4000-8000-000000000001', 'split-cook@example.test', now(),
   '{"account_type":"cook","full_name":"Split Test Cook","phone":"+919876543210","supported_cuisines":["North Indian"],"service_postal_codes":["444444"],"available_weekdays":[1,2,3,4,5,6,7],"available_from":"08:00","available_to":"18:00"}'),
  ('e2000000-0000-4000-8000-000000000002', 'split-customer@example.test', now(),
   '{"account_type":"customer","full_name":"Split Test Customer"}');

select public.review_cook_application(
  'e2000000-0000-4000-8000-000000000001', 'approve',
  'e2000000-0000-4000-8000-000000000002', null
);
insert into public.customer_addresses
  (id, user_id, label, address_line_1, city, state, postal_code)
values ('e2000000-0000-4000-8000-000000000003',
  'e2000000-0000-4000-8000-000000000002',
  'Home', '1 Test Street', 'Pune', 'Maharashtra', '444444');

insert into public.cook_profiles
  (display_name, supported_cuisines, can_cook_non_veg, service_postal_codes,
   available_weekdays, available_from, available_to, is_active)
select 'Split Helper ' || n, array['North Indian'], n <= 3,
  array['444444'], array[1,2,3,4,5,6,7]::smallint[], '08:00', '18:00', true
from generate_series(1, 10) as n;

insert into public.service_areas (id, name, city, state, postal_codes, is_active)
values ('e2000000-0000-4000-8000-000000000004', 'Split Test Locality',
  'Pune', 'Maharashtra', array['444444'], true);
update public.customer_addresses
set service_area_id = 'e2000000-0000-4000-8000-000000000004'
where id = 'e2000000-0000-4000-8000-000000000003';
insert into public.cook_service_areas (cook_id, service_area_id)
values ('e2000000-0000-4000-8000-000000000001',
  'e2000000-0000-4000-8000-000000000004');
update public.cook_profiles
set primary_service_area_id = 'e2000000-0000-4000-8000-000000000004'
where id = 'e2000000-0000-4000-8000-000000000001';

insert into public.cook_documents (cook_id, kind, object_path, status)
select 'e2000000-0000-4000-8000-000000000001', kind,
  'split-fixture/' || kind, 'approved'
from unnest(array['identity','address','police','photo']) kind;

insert into public.customer_bookings
  (customer_id, address_id, cook_id, cook_name, schedule_type, service_date,
   start_time, end_time, assignment_mode)
values ('e2000000-0000-4000-8000-000000000002',
  'e2000000-0000-4000-8000-000000000003',
  'e2000000-0000-4000-8000-000000000001', 'Split Test Cook',
  'one_time', (now() at time zone 'Asia/Kolkata')::date + 1,
  '13:00', '14:00', 'choose');

update public.workforce_meal_windows
set start_minute = 540 where id = 'breakfast_lunch';
update public.platform_settings
set numeric_value = 99 where key = 'workforce_reserve_percentage';
select is((select numeric_value from public.platform_settings
  where key = 'workforce_reserve_percentage'), 99::numeric,
  'test uses a high reserve without changing booking rules');

select set_config('request.jwt.claim.sub', 'e2000000-0000-4000-8000-000000000002', true);
set local role authenticated;
select is((select count(*)::integer from public.find_available_cooks(
  'e2000000-0000-4000-8000-000000000003', null, 'one_time',
  (now() at time zone 'Asia/Kolkata')::date + 1, null, null, '09:00', '10:00'
)), 0, 'Unconfigured cooks are not available for new bookings');
select throws_ok($$select public.create_customer_booking_with_menu_and_party_size(
  'e2000000-0000-4000-8000-000000000003', 'one_time',
  (now() at time zone 'Asia/Kolkata')::date + 1, null, null, '09:00',
  'choose', 'e2000000-0000-4000-8000-000000000001',
  array[]::uuid[], array[]::uuid[], 1::smallint
)$$, 'P0001', 'The selected cook is no longer available',
  'Booking creation rejects unconfigured cooks');

select set_config('request.jwt.claim.sub', 'e2000000-0000-4000-8000-000000000001', true);
select lives_ok($$select public.update_cook_availability(
  array['444444'], array[1,2,3,4,5,6,7]::smallint[],
  '08:00', '12:00', '16:00', '20:00'
)$$, 'Cook can save eight hours despite an existing visit outside the windows');
select throws_ok($$select public.update_cook_availability(
  array['444444'], array[1,2,3,4,5,6,7]::smallint[],
  '08:00', '12:00', '16:00', '20:01'
)$$, 'P0001', 'Choose valid morning and evening hours totaling at most 8 hours',
  'More than eight hours is rejected');
select throws_ok($$select public.update_cook_availability(
  array['444444'], array[1,2,3,4,5,6,7]::smallint[],
  '05:59', '09:00', '16:00', '20:00'
)$$, 'P0001', 'Choose valid morning and evening hours totaling at most 8 hours',
  'Availability cannot start before 6 am');
select throws_ok($$select public.update_cook_availability(
  array['444444'], array[1,2,3,4,5,6,7]::smallint[],
  '08:00', '12:00', '16:00', null
)$$, 'P0001', 'Choose valid morning and evening hours totaling at most 8 hours',
  'Both windows are required');
select is((select count(*)::integer from public.customer_bookings
  where cook_id = 'e2000000-0000-4000-8000-000000000001'
    and status = 'confirmed'), 1, 'Existing confirmed booking remains');

select set_config('request.jwt.claim.sub', 'e2000000-0000-4000-8000-000000000002', true);
select is((select count(*)::integer from public.find_available_cooks(
  'e2000000-0000-4000-8000-000000000003', null, 'one_time',
  (now() at time zone 'Asia/Kolkata')::date + 1, null, null, '08:00', '09:00'
)), 1, 'Booking outside meal windows remains eligible despite reserve');
select is((select count(*)::integer from public.find_available_cooks(
  'e2000000-0000-4000-8000-000000000003', null, 'one_time',
  (now() at time zone 'Asia/Kolkata')::date + 1, null, null, '09:00', '10:00'
)), 1, 'Booking inside a meal window remains eligible');
select is((select count(*)::integer from public.find_available_cooks(
  'e2000000-0000-4000-8000-000000000003', null, 'one_time',
  (now() at time zone 'Asia/Kolkata')::date + 1, null, null, '08:00', '09:30'
)), 1, 'A full 90-minute visit fits the saved shift');
select is((select count(*)::integer from public.find_available_cooks(
  'e2000000-0000-4000-8000-000000000003', null, 'one_time',
  (now() at time zone 'Asia/Kolkata')::date + 1, null, null, '08:00', '10:00'
)), 1, 'A full 120-minute visit fits the saved shift');
select is((select count(*)::integer from public.find_available_cooks(
  'e2000000-0000-4000-8000-000000000003', null, 'one_time',
  (now() at time zone 'Asia/Kolkata')::date + 1, null, null, '11:00', '12:30'
)), 0, 'A full 90-minute visit cannot extend beyond the saved shift');
savepoint conflict_case;
reset role;
insert into public.customer_bookings
  (customer_id, address_id, cook_id, cook_name, schedule_type, service_date,
   start_time, end_time, assignment_mode)
values ('e2000000-0000-4000-8000-000000000002',
  'e2000000-0000-4000-8000-000000000003',
  'e2000000-0000-4000-8000-000000000001', 'Split Test Cook',
  'one_time', (now() at time zone 'Asia/Kolkata')::date + 1,
  '09:30', '10:30', 'choose');
set local role authenticated;
select is((select count(*)::integer from public.find_available_cooks(
  'e2000000-0000-4000-8000-000000000003', null, 'one_time',
  (now() at time zone 'Asia/Kolkata')::date + 1, null, null, '09:00', '11:00'
)), 0, 'An overlapping confirmed booking remains ineligible');
rollback to savepoint conflict_case;
select is((select count(*)::integer from public.find_available_cooks(
  'e2000000-0000-4000-8000-000000000003', null, 'one_time',
  (now() at time zone 'Asia/Kolkata')::date + 1, null, null, '19:00', '20:00'
)), 1, 'Evening end boundary matches');
select is((select count(*)::integer from public.find_available_cooks(
  'e2000000-0000-4000-8000-000000000003', null, 'one_time',
  (now() at time zone 'Asia/Kolkata')::date + 1, null, null, '12:00', '13:00'
)), 0, 'Gap between windows does not match');
select is((select count(*)::integer from public.find_available_cooks(
  'e2000000-0000-4000-8000-000000000003', null, 'one_time',
  (now() at time zone 'Asia/Kolkata')::date + 1, null, null, '11:30', '16:30'
)), 0, 'A visit cannot span both windows');
select is((select count(*)::integer from public.find_available_cooks(
  'e2000000-0000-4000-8000-000000000003', null, 'recurring',
  null, (now() at time zone 'Asia/Kolkata')::date + 1,
  array[1,2,3,4,5]::smallint[], '16:00', '17:00'
)), 1, 'Weekly availability uses the evening window');
select is((select count(*)::integer from public.find_available_cooks(
  'e2000000-0000-4000-8000-000000000003', null, 'recurring',
  null, (now() at time zone 'Asia/Kolkata')::date + 1,
  null, '12:00', '13:00'
)), 0, 'Monthly availability does not use the gap');
select throws_ok($$select public.create_customer_booking_with_menu_and_party_size(
  'e2000000-0000-4000-8000-000000000003', 'one_time',
  (now() at time zone 'Asia/Kolkata')::date + 1, null, null, '12:00',
  'choose', 'e2000000-0000-4000-8000-000000000001',
  array[]::uuid[], array[]::uuid[], 1::smallint
)$$, 'P0001', 'The selected cook is no longer available',
  'Booking creation rejects the gap');
create temporary table split_created_booking as
select public.create_customer_booking_with_menu_and_party_size(
  'e2000000-0000-4000-8000-000000000003', 'one_time',
  (now() at time zone 'Asia/Kolkata')::date + 1, null, null, '10:00',
  'choose', 'e2000000-0000-4000-8000-000000000001',
  array[]::uuid[], array[]::uuid[], 1::smallint
) as id;
select is((select count(*)::integer from split_created_booking), 1,
  'A booking inside a window is created');
select throws_ok($$select public.reschedule_customer_booking(
  (select id from split_created_booking), 'one_time',
  (now() at time zone 'Asia/Kolkata')::date + 1, null, null, '12:00',
  'keep', null
)$$, 'P0001', 'The selected cook is no longer available',
  'Rescheduling rejects the gap');

select * from finish();
rollback;
