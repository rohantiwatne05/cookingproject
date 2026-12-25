begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(15);

insert into auth.users (id, email, raw_user_meta_data)
values
  ('f8000000-0000-4000-8000-000000000001', 'place-customer@example.test', '{"account_type":"customer","full_name":"Place Customer"}'),
  ('f8000000-0000-4000-8000-000000000002', 'place-cook@example.test', '{}'),
  ('f8000000-0000-4000-8000-000000000003', 'place-other-cook@example.test', '{}');
insert into public.customer_addresses
  (id, user_id, label, address_line_1, city, state, postal_code)
values ('f8000000-0000-4000-8000-000000000004',
  'f8000000-0000-4000-8000-000000000001', 'Home', '1 Place Street',
  'Pune', 'Maharashtra', '411001');
insert into public.cook_profiles
  (id, display_name, supported_cuisines, service_postal_codes, available_weekdays,
   available_from, available_to, is_active)
values
  ('f8000000-0000-4000-8000-000000000002', 'Place Cook',
   array['North Indian'], array['411001'], array[1,2,3,4,5,6,7]::smallint[],
   '00:00', '23:59', true),
  ('f8000000-0000-4000-8000-000000000003', 'Other Cook',
   array['North Indian'], array['411001'], array[1,2,3,4,5,6,7]::smallint[],
   '00:00', '23:59', true);
insert into public.customer_bookings
  (id, customer_id, address_id, cook_id, cook_name, cuisine,
   schedule_type, service_date, start_time, end_time, assignment_mode)
values
  ('f8000000-0000-4000-8000-000000000005',
   'f8000000-0000-4000-8000-000000000001',
   'f8000000-0000-4000-8000-000000000004',
   'f8000000-0000-4000-8000-000000000002',
   'Place Cook', null, 'one_time', current_date, '00:00', '23:59', 'auto');

select ok(not has_function_privilege('anon', 'public.confirm_customer_booking_place(uuid,text,text)', 'execute'),
  'anonymous callers cannot confirm a location');
select set_config('request.jwt.claim.sub', 'f8000000-0000-4000-8000-000000000003', true);
set local role authenticated;
select throws_ok(
  $$select public.confirm_customer_booking_place('f8000000-0000-4000-8000-000000000005', 'place-1', '1 Place Street, Pune, Maharashtra, 411001')$$,
  'P0001', 'Booking not found or unavailable', 'another user cannot confirm the location');
reset role;
select set_config('request.jwt.claim.sub', 'f8000000-0000-4000-8000-000000000001', true);
set local role authenticated;
select throws_ok(
  $$select public.confirm_customer_booking_place('f8000000-0000-4000-8000-000000000005', ' ', '1 Place Street, Pune, Maharashtra, 411001')$$,
  'P0001', 'Invalid place', 'blank place IDs are rejected');
select lives_ok(
  $$select public.confirm_customer_booking_place('f8000000-0000-4000-8000-000000000005', 'place-1', '1 Place Street, Pune, Maharashtra, 411001')$$,
  'customer confirms a booking location');
select is((select place_id from public.booking_destinations), 'place-1',
  'customer can read their confirmed place');
reset role;
select set_config('request.jwt.claim.sub', 'f8000000-0000-4000-8000-000000000003', true);
set local role authenticated;
select is((select count(*) from public.booking_destinations), 0::bigint,
  'unassigned cooks cannot read the place');
reset role;
select set_config('request.jwt.claim.sub', 'f8000000-0000-4000-8000-000000000002', true);
set local role authenticated;
select is((select count(*) from public.booking_destinations), 1::bigint,
  'assigned active cook can read the current place');
with changed as (update public.booking_destinations set place_id = 'changed' returning booking_id)
select is((select count(*) from changed), 0::bigint,
  'cook cannot directly alter location confirmation');
reset role;
update public.cook_profiles set is_active = false
where id = 'f8000000-0000-4000-8000-000000000002';
set local role authenticated;
select is((select count(*) from public.booking_destinations), 0::bigint,
  'inactive assigned cooks cannot read the place');
reset role;
update public.cook_profiles set is_active = true
where id = 'f8000000-0000-4000-8000-000000000002';
update public.booking_destinations set confirmed_at = statement_timestamp() - interval '30 days';
set local role authenticated;
select is((select count(*) from public.booking_destinations), 0::bigint,
  'cook cannot read an expired confirmation');
reset role;
select set_config('request.jwt.claim.sub', 'f8000000-0000-4000-8000-000000000001', true);
set local role authenticated;
select is((select count(*) from public.booking_destinations), 1::bigint,
  'customer can still see an expired confirmation');
select lives_ok(
  $$select public.confirm_customer_booking_place('f8000000-0000-4000-8000-000000000005', 'place-2', '1 Place Street, Pune, Maharashtra, 411001')$$,
  'customer can reconfirm an expired place');
reset role;
update public.customer_addresses set address_line_1 = '2 Place Street'
where id = 'f8000000-0000-4000-8000-000000000004';
select is((select count(*) from public.booking_destinations), 0::bigint,
  'editing the cooking address invalidates confirmation');
set local role authenticated;
select throws_ok(
  $$select public.confirm_customer_booking_place('f8000000-0000-4000-8000-000000000005', 'place-2', '1 Place Street, Pune, Maharashtra, 411001')$$,
  'P0001', 'Address changed; refresh and try again', 'stale address confirmations are rejected');
reset role;
update public.customer_bookings set status = 'cancelled'
where id = 'f8000000-0000-4000-8000-000000000005';
set local role authenticated;
select throws_ok(
  $$select public.confirm_customer_booking_place('f8000000-0000-4000-8000-000000000005', 'place-2', '2 Place Street, Pune, Maharashtra, 411001')$$,
  'P0001', 'Booking not found or unavailable', 'cancelled bookings cannot be confirmed');
select * from finish();
rollback;
