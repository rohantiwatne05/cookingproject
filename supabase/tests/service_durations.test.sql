begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

insert into auth.users (id, email, raw_user_meta_data) values
 ('d9000000-0000-4000-8000-000000000001', 'duration-customer@example.test', '{"account_type":"customer","full_name":"Duration Test"}'),
 ('d9000000-0000-4000-8000-000000000002', 'duration-cook@example.test', '{}'),
 ('d9000000-0000-4000-8000-000000000003', 'duration-admin@example.test', '{}');
insert into public.service_areas (id, name, city, state, postal_codes, is_active)
values ('d9000000-0000-4000-8000-000000000004', 'Duration Test', 'Pune', 'Maharashtra', array['454543'], true);
insert into public.customer_addresses (id, user_id, label, address_line_1, city, state, postal_code, service_area_id)
values ('d9000000-0000-4000-8000-000000000005', 'd9000000-0000-4000-8000-000000000001',
  'Home', '1 Test Street', 'Pune', 'Maharashtra', '454543', 'd9000000-0000-4000-8000-000000000004');
insert into public.cook_profiles (
  id, display_name, supported_cuisines, can_cook_non_veg, service_postal_codes,
  available_weekdays, available_from, available_to, evening_available_from, evening_available_to, is_active
)
values ('d9000000-0000-4000-8000-000000000002', 'Duration Cook', array['North Indian'],
  true, array['454543'], array[1,2,3,4,5,6,7]::smallint[], '08:00', '12:00', '16:00', '20:00', true);
insert into public.cook_profiles (display_name, supported_cuisines, can_cook_non_veg,
  service_postal_codes, available_weekdays, available_from, available_to, is_active)
select 'Duration Helper ' || n, array['North Indian'], n <= 2, array['454543'],
  array[1,2,3,4,5,6,7]::smallint[], '08:00', '18:00', true from generate_series(1,10) n;
insert into public.cook_service_areas (cook_id, service_area_id)
values ('d9000000-0000-4000-8000-000000000002', 'd9000000-0000-4000-8000-000000000004');
update public.cook_profiles set primary_service_area_id = 'd9000000-0000-4000-8000-000000000004'
where id = 'd9000000-0000-4000-8000-000000000002';
insert into public.cook_documents (cook_id, kind, object_path, status)
select 'd9000000-0000-4000-8000-000000000002', kind, 'duration/' || kind, 'approved'
from unnest(array['identity','address','police','photo']) kind;

select is((select count(*)::int from public.service_duration_options where enabled), 0,
  'all optional durations are disabled by default');
select ok(not has_function_privilege('authenticated',
  'public.update_service_duration_options(smallint[],uuid)', 'execute'), 'customers cannot change settings');
select ok(not has_table_privilege('authenticated', 'public.service_duration_options', 'update'),
  'customers cannot update settings directly');
select set_config('request.jwt.claim.sub','d9000000-0000-4000-8000-000000000001',true);
set local role authenticated;
select throws_ok($$ select public.create_customer_booking_with_duration(
  'd9000000-0000-4000-8000-000000000005', 'one_time',
  (now() at time zone 'Asia/Kolkata')::date + 11, null, null, '09:00', 'choose',
  'd9000000-0000-4000-8000-000000000002', array[]::uuid[], array[]::uuid[], 2::smallint, 105::smallint) $$,
  'P0001', 'Selected service duration is not enabled', 'disabled option rejected by backend');
select throws_ok($$ select public.create_customer_booking_with_duration(
  'd9000000-0000-4000-8000-000000000005', 'one_time',
  (now() at time zone 'Asia/Kolkata')::date + 11, null, null, '09:00', 'choose',
  'd9000000-0000-4000-8000-000000000002', array[]::uuid[], array[]::uuid[], 2::smallint, 100::smallint) $$,
  'P0001', 'Selected service duration is not enabled', 'unsupported duration rejected by backend');
create temporary table duration_bookings (label text, id uuid);
insert into duration_bookings values ('default', public.create_customer_booking_with_menu_and_party_size(
  'd9000000-0000-4000-8000-000000000005', 'one_time',
  (now() at time zone 'Asia/Kolkata')::date + 10, null, null, '09:00', 'choose',
  'd9000000-0000-4000-8000-000000000002', array[]::uuid[], array[]::uuid[], 2::smallint));
reset role;
select is((select service_duration_minutes from public.customer_bookings where id = (select id from duration_bookings where label = 'default')),
  60, 'legacy booking retains the 60-minute party-size duration');
set local role service_role;
select public.update_service_duration_options(array[90,105,120]::smallint[], 'd9000000-0000-4000-8000-000000000003');
reset role;
set local role authenticated;
insert into duration_bookings
select minutes::text, public.create_customer_booking_with_duration(
  'd9000000-0000-4000-8000-000000000005', 'one_time',
  (now() at time zone 'Asia/Kolkata')::date + 10 + row_number() over (order by minutes)::integer,
  null, null, '09:00', 'choose', 'd9000000-0000-4000-8000-000000000002',
  array[]::uuid[], array[]::uuid[], 2::smallint, minutes)
from public.service_duration_options order by minutes;
reset role;
select results_eq(
  $$ select b.service_duration_minutes from public.customer_bookings b
    join duration_bookings d on d.id = b.id where d.label <> 'default'
    order by b.service_duration_minutes $$,
  $$ values (90), (105), (120) $$, 'all enabled durations are stored consistently');
select is((select end_time::text from public.customer_bookings where id = (select id from duration_bookings where label = '105')),
  '10:45:00', '105-minute booking stores the full service interval');
select is((select count(*)::int from public.customer_bookings
  where customer_id = 'd9000000-0000-4000-8000-000000000001' and optional_duration_selected), 3,
  'only opt-in bookings use optional duration pricing');
set local role authenticated;
select is((select count(*)::int from public.find_available_cooks(
  'd9000000-0000-4000-8000-000000000005', null, 'one_time',
  (now() at time zone 'Asia/Kolkata')::date + 12, null, null, '10:30', '11:00')),
  0, 'selected duration blocks a partial booking overlap');
select is((select count(*)::int from public.find_available_cooks(
  'd9000000-0000-4000-8000-000000000005', null, 'one_time',
  (now() at time zone 'Asia/Kolkata')::date + 12, null, null, '10:51', '11:00')),
  1, 'booking after the transition buffer is available');
select is((select count(*)::int from public.find_available_cooks(
  'd9000000-0000-4000-8000-000000000005', null, 'one_time',
  (now() at time zone 'Asia/Kolkata')::date + 11, null, null, '10:15', '10:45')),
  0, '90-minute booking blocks overlap through its end');
select is((select count(*)::int from public.find_available_cooks(
  'd9000000-0000-4000-8000-000000000005', null, 'one_time',
  (now() at time zone 'Asia/Kolkata')::date + 13, null, null, '10:45', '11:15')),
  0, '120-minute booking blocks overlap through its end');
select is((select count(*)::int from public.find_available_cooks(
  'd9000000-0000-4000-8000-000000000005', null, 'one_time',
  (now() at time zone 'Asia/Kolkata')::date + 11, null, null, '10:36', '11:00')),
  1, '90-minute booking allows an interval after the buffer');
select is((select count(*)::int from public.find_available_cooks(
  'd9000000-0000-4000-8000-000000000005', null, 'one_time',
  (now() at time zone 'Asia/Kolkata')::date + 13, null, null, '11:06', '11:30')),
  1, '120-minute booking allows an interval after the buffer');
insert into duration_bookings values ('recurring', public.create_customer_booking_with_duration(
  'd9000000-0000-4000-8000-000000000005', 'recurring', null,
  (now() at time zone 'Asia/Kolkata')::date + 20,
  array[1,2,3,4,5]::smallint[],
  '09:00', 'choose', 'd9000000-0000-4000-8000-000000000002',
  array[]::uuid[], array[]::uuid[], 2::smallint, 105::smallint));
select is((select count(*)::int from public.find_available_cooks(
  'd9000000-0000-4000-8000-000000000005', null, 'one_time',
  (now() at time zone 'Asia/Kolkata')::date + 27 +
    case extract(isodow from (now() at time zone 'Asia/Kolkata')::date + 27)::integer
      when 6 then 2 when 7 then 1 else 0 end,
  null, null, '10:30', '11:00')),
  0, 'recurring occurrence reserves the selected full duration');
reset role;
set local role service_role;
select public.update_service_duration_options(array[]::smallint[], 'd9000000-0000-4000-8000-000000000003');
reset role;
select is((select service_duration_minutes from public.customer_bookings where id = (select id from duration_bookings where label = '105')),
  105, 'disabling options does not change existing confirmed bookings');
set local role authenticated;
select public.reschedule_customer_booking((select id from duration_bookings where label = '105'),
  'one_time', (now() at time zone 'Asia/Kolkata')::date + 16, null, null, '09:15', 'keep', null);
reset role;
select is((select end_time::text from public.customer_bookings where id = (select id from duration_bookings where label = '105')),
  '11:00:00', 'rescheduling preserves the stored 105-minute duration even when disabled');
select is((select service_duration_minutes from public.customer_bookings where id = (select id from duration_bookings where label = '105')),
  105, 'rescheduled duration remains unchanged');
select ok((select has_insufficient_gap from public.preview_rise_daily_schedule(jsonb_build_array(
  jsonb_build_object('start_time','09:00','duration_minutes',
    (select service_duration_minutes from public.customer_bookings where id = (select id from duration_bookings where label = '105')),
    'address_id', 'd9000000-0000-4000-8000-000000000005'),
  jsonb_build_object('start_time','11:05','duration_minutes',60,
    'address_id', 'd9000000-0000-4000-8000-000000000004')
))), 'travel preview detects insufficient gap using the stored duration');
select * from finish();
rollback;
