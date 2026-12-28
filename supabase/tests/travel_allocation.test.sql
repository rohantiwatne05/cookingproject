begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

insert into auth.users (id, email, raw_user_meta_data) values
 ('f1000000-0000-4000-8000-000000000001', 'travel-customer@example.test', '{"account_type":"customer","full_name":"Travel Customer"}'),
 ('f1000000-0000-4000-8000-000000000002', 'travel-sql-admin@example.test', '{}');
insert into public.service_areas (id, name, city, state, postal_codes, is_active) values
 ('f1000000-0000-4000-8000-000000000003', 'Travel A', 'Pune', 'Maharashtra', array['454531'], true),
 ('f1000000-0000-4000-8000-000000000004', 'Travel B', 'Pune', 'Maharashtra', array['454531'], true);
insert into public.customer_addresses
 (id, user_id, label, address_line_1, city, state, postal_code, service_area_id) values
 ('f1000000-0000-4000-8000-000000000005', 'f1000000-0000-4000-8000-000000000001', 'Home', '1 Test Street', 'Pune', 'Maharashtra', '454531', 'f1000000-0000-4000-8000-000000000003'),
 ('f1000000-0000-4000-8000-000000000006', 'f1000000-0000-4000-8000-000000000001', 'Work', '2 Test Street', 'Pune', 'Maharashtra', '454531', 'f1000000-0000-4000-8000-000000000003'),
 ('f1000000-0000-4000-8000-000000000007', 'f1000000-0000-4000-8000-000000000001', 'Other', '3 Test Street', 'Pune', 'Maharashtra', '454531', 'f1000000-0000-4000-8000-000000000004'),
 ('f1000000-0000-4000-8000-000000000011', 'f1000000-0000-4000-8000-000000000001', 'Other work', '4 Test Street', 'Pune', 'Maharashtra', '454531', 'f1000000-0000-4000-8000-000000000004');
insert into public.cook_profiles (
 id, display_name, supported_cuisines, can_cook_non_veg, service_postal_codes,
 available_weekdays, available_from, available_to, evening_available_from, evening_available_to, is_active
) values (
 'f1000000-0000-4000-8000-000000000008', 'Travel Cook', array['North Indian'], true,
 array['454531'], array[1,2,3,4,5,6,7]::smallint[], '08:00', '14:00', '16:00', '18:00', true
);
insert into public.cook_profiles
 (display_name, supported_cuisines, can_cook_non_veg, service_postal_codes,
  available_weekdays, available_from, available_to, is_active)
select 'Travel Helper ' || n, array['North Indian'], n <= 2, array['454531'],
 array[1,2,3,4,5,6,7]::smallint[], '08:00', '18:00', true from generate_series(1,10) n;
insert into public.cook_service_areas (cook_id, service_area_id) values
 ('f1000000-0000-4000-8000-000000000008','f1000000-0000-4000-8000-000000000003'),
 ('f1000000-0000-4000-8000-000000000008','f1000000-0000-4000-8000-000000000004');
update public.cook_profiles set primary_service_area_id = 'f1000000-0000-4000-8000-000000000003'
where id = 'f1000000-0000-4000-8000-000000000008';
insert into public.cook_documents (cook_id, kind, object_path, status)
select 'f1000000-0000-4000-8000-000000000008', kind, 'travel-test/' || kind, 'approved'
from unnest(array['identity','address','police','photo']) kind;
insert into public.catalogue_meals (id, name, sort_order, is_active)
values ('breakfast', 'Breakfast', 1, true);
insert into public.catalogue_subcategories (id, meal_id, name, sort_order, is_active)
values ('f1000000-0000-4000-8000-000000000012', 'breakfast', 'Travel dishes', 1, true);
insert into public.catalogue_dishes (id, name, dietary_type, is_active)
values ('f1000000-0000-4000-8000-000000000013', 'Travel Dish', 'vegetarian', true);
insert into public.catalogue_meal_dishes (subcategory_id, dish_id, is_active)
values ('f1000000-0000-4000-8000-000000000012', 'f1000000-0000-4000-8000-000000000013', true);
insert into public.customer_bookings
 (id, customer_id, address_id, cook_id, cook_name, party_size, schedule_type, service_date, start_time, end_time, assignment_mode)
values
 ('f1000000-0000-4000-8000-000000000009','f1000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000005','f1000000-0000-4000-8000-000000000008','Travel Cook',2,'one_time',(now() at time zone 'Asia/Kolkata')::date + 10,'09:00','10:00','choose'),
 ('f1000000-0000-4000-8000-000000000010','f1000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000007','f1000000-0000-4000-8000-000000000008','Travel Cook',2,'one_time',(now() at time zone 'Asia/Kolkata')::date + 10,'12:00','13:00','choose');

select ok(not has_table_privilege('authenticated', 'public.locality_travel_times', 'select'), 'customers cannot read route configuration');
select ok(not has_function_privilege('authenticated', 'public.update_locality_travel_time(uuid,uuid,integer,uuid)', 'execute'), 'customers cannot change route configuration');
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000001',true);
set local role authenticated;
select is((select count(*)::int from public.find_available_cooks(
 'f1000000-0000-4000-8000-000000000006', null, 'one_time',
 (now() at time zone 'Asia/Kolkata')::date + 10, null, null, '10:30','11:30')), 0,
 'unknown travel time rejects a candidate');
select throws_ok($$ select public.create_one_time_booking_with_quote(
 'f1000000-0000-4000-8000-000000000014', 'f1000000-0000-4000-8000-000000000006',
 (now() at time zone 'Asia/Kolkata')::date + 10, '10:30', 'auto',
 null, array['f1000000-0000-4000-8000-000000000013']::uuid[], array[]::uuid[],
 2::smallint, null, 119, 119) $$,
 'P0001', 'No cook is available for the selected address and timing', 'automatic assignment rejects unknown travel');

reset role;
set local role service_role;
select throws_ok($$ select public.update_locality_travel_time(
 'f1000000-0000-4000-8000-000000000003', 'f1000000-0000-4000-8000-000000000004',
 0, 'f1000000-0000-4000-8000-000000000002') $$,
 'P0001', 'Choose valid localities and travel minutes', 'zero-minute different-address travel cannot be configured');
select public.update_locality_travel_time('f1000000-0000-4000-8000-000000000003','f1000000-0000-4000-8000-000000000003',24,'f1000000-0000-4000-8000-000000000002');
select public.update_locality_travel_time('f1000000-0000-4000-8000-000000000003','f1000000-0000-4000-8000-000000000004',24,'f1000000-0000-4000-8000-000000000002');
reset role;
set local role authenticated;
select is((select count(*)::int from public.find_available_cooks(
 'f1000000-0000-4000-8000-000000000006', null, 'one_time',
 (now() at time zone 'Asia/Kolkata')::date + 10, null, null, '10:30','11:30')), 1,
 'both directional travel times and the six-minute buffer fit exactly');
reset role;
update public.platform_settings set numeric_value = 7 where key = 'rise_visit_buffer_minutes';
set local role authenticated;
select is((select count(*)::int from public.find_available_cooks(
 'f1000000-0000-4000-8000-000000000006', null, 'one_time',
 (now() at time zone 'Asia/Kolkata')::date + 10, null, null, '10:30','11:30')), 0,
 'changing the configured buffer changes travel feasibility');
reset role;
update public.platform_settings set numeric_value = 6 where key = 'rise_visit_buffer_minutes';
set local role authenticated;
select is((select count(*)::int from public.find_available_cooks(
 'f1000000-0000-4000-8000-000000000006', null, 'one_time',
 (now() at time zone 'Asia/Kolkata')::date + 10, null, null, '10:29','11:30')), 0,
 'insufficient previous travel gap rejects the candidate');
select is((select count(*)::int from public.find_available_cooks(
 'f1000000-0000-4000-8000-000000000006', null, 'one_time',
 (now() at time zone 'Asia/Kolkata')::date + 10, null, null, '10:30','11:31')), 0,
 'insufficient next travel gap rejects the candidate');
select is((select count(*)::int from public.find_available_cooks(
 'f1000000-0000-4000-8000-000000000005', null, 'one_time',
 (now() at time zone 'Asia/Kolkata')::date + 10, null, null, '10:06','11:30')), 1,
 'same address requires the buffer but no configured travel time');
select is((select count(*)::int from public.find_available_cooks(
 'f1000000-0000-4000-8000-000000000005', null, 'one_time',
 (now() at time zone 'Asia/Kolkata')::date + 10, null, null, '10:05','11:30')), 0,
 'same address still requires the configured buffer');
select is((select count(*)::int from public.find_available_cooks(
 'f1000000-0000-4000-8000-000000000011', null, 'one_time',
 (now() at time zone 'Asia/Kolkata')::date + 10, null, null, '10:30','11:30')), 0,
 'a configured forward route does not imply a same-locality or reverse route');

create temporary table travel_created as select public.create_one_time_booking_with_quote(
 'f1000000-0000-4000-8000-000000000015', 'f1000000-0000-4000-8000-000000000006',
 (now() at time zone 'Asia/Kolkata')::date + 10, '10:30', 'choose',
 'f1000000-0000-4000-8000-000000000008',
 array['f1000000-0000-4000-8000-000000000013']::uuid[], array[]::uuid[],
 2::smallint, null, 119, 119) as id;
select is((select count(*)::int from travel_created), 1, 'a customer booking is accepted when travel fits');
select is(public.reschedule_customer_booking((select id from travel_created),
 'one_time', (now() at time zone 'Asia/Kolkata')::date + 10, null, null, '10:30', 'keep', null),
 (select id from travel_created), 'a feasible reschedule reuses the saved duration');
select throws_ok($$ select public.reschedule_customer_booking((select id from travel_created),
 'one_time', (now() at time zone 'Asia/Kolkata')::date + 10, null, null, '10:29', 'keep', null) $$,
 'P0001', 'The selected cook is no longer available', 'rescheduling rechecks travel using the stored duration');
select is((select start_time from public.customer_bookings where id = (select id from travel_created)),
 '10:30'::time, 'failed rescheduling preserves the confirmed booking');

reset role;
insert into public.customer_bookings
 (customer_id, address_id, cook_id, cook_name, party_size, schedule_type, service_date, start_time, end_time, assignment_mode)
values
 ('f1000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000005','f1000000-0000-4000-8000-000000000008','Travel Cook',2,'one_time',(now() at time zone 'Asia/Kolkata')::date + 15,'08:00','09:00','choose'),
 ('f1000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000007','f1000000-0000-4000-8000-000000000008','Travel Cook',2,'one_time',(now() at time zone 'Asia/Kolkata')::date + 15,'12:30','13:30','choose');
set local role authenticated;
select results_eq(
 $$ select ending.end_time, count(available.id)
    from (values ('10:30'::time), ('11:00'::time), ('11:15'::time), ('11:30'::time), ('12:00'::time)) as ending(end_time)
    left join lateral public.find_available_cooks(
      'f1000000-0000-4000-8000-000000000006', null, 'one_time',
      (now() at time zone 'Asia/Kolkata')::date + 15, null, null, '09:30', ending.end_time
    ) as available on true
    group by ending.end_time order by ending.end_time $$,
 $$ values ('10:30'::time, 1::bigint), ('11:00'::time, 1::bigint),
    ('11:15'::time, 1::bigint), ('11:30'::time, 1::bigint), ('12:00'::time, 1::bigint) $$,
 '60, 90, 105, 120 and 150 minute visits use their entire interval');
select is((select count(*)::int from public.find_available_cooks(
 'f1000000-0000-4000-8000-000000000006', null, 'one_time',
 (now() at time zone 'Asia/Kolkata')::date + 15, null, null, '09:30','12:01')), 0,
 'the next travel gap is measured from the actual service end');

reset role;
set local role service_role;
select public.update_service_duration_options(array[105]::smallint[], 'f1000000-0000-4000-8000-000000000002');
reset role;
set local role authenticated;
create temporary table selected_travel_booking as
select public.create_one_time_booking_with_quote(
 'f1000000-0000-4000-8000-000000000016', 'f1000000-0000-4000-8000-000000000006',
 (now() at time zone 'Asia/Kolkata')::date + 15, '09:30', 'choose',
 'f1000000-0000-4000-8000-000000000008',
 array['f1000000-0000-4000-8000-000000000013']::uuid[], array[]::uuid[],
 2::smallint, 105::smallint, 119, 208) as id;
select is((select service_duration_minutes from public.customer_bookings where id = (select id from selected_travel_booking)),
 105, 'the created booking stores the selected 105-minute service interval');
select is(public.reschedule_customer_booking((select id from selected_travel_booking),
 'one_time', (now() at time zone 'Asia/Kolkata')::date + 15, null, null, '10:15', 'keep', null),
 (select id from selected_travel_booking), 'a 105-minute booking can reschedule with an exact travel gap');
select throws_ok($$ select public.reschedule_customer_booking((select id from selected_travel_booking),
 'one_time', (now() at time zone 'Asia/Kolkata')::date + 15, null, null, '10:16', 'keep', null) $$,
 'P0001', 'The selected cook is no longer available',
 'rescheduling uses the saved 105-minute duration to reject an insufficient next gap');
select is((select start_time from public.customer_bookings where id = (select id from selected_travel_booking)),
 '10:15'::time, 'failed 105-minute rescheduling leaves the confirmed booking unchanged');

reset role;
insert into public.customer_bookings
 (customer_id, address_id, cook_id, cook_name, party_size, schedule_type, service_date, start_time, end_time, assignment_mode)
values
 ('f1000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000005','f1000000-0000-4000-8000-000000000008','Travel Cook',2,'one_time',(now() at time zone 'Asia/Kolkata')::date + 16,'08:00','09:00','choose'),
 ('f1000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000007','f1000000-0000-4000-8000-000000000008','Travel Cook',2,'one_time',(now() at time zone 'Asia/Kolkata')::date + 16,'09:40','10:10','choose');
set local role service_role;
select public.update_locality_travel_time('f1000000-0000-4000-8000-000000000003','f1000000-0000-4000-8000-000000000003',200,'f1000000-0000-4000-8000-000000000002');
select public.update_locality_travel_time('f1000000-0000-4000-8000-000000000004','f1000000-0000-4000-8000-000000000003',24,'f1000000-0000-4000-8000-000000000002');
reset role;
set local role authenticated;
select is((select count(*)::int from public.find_available_cooks(
 'f1000000-0000-4000-8000-000000000006', null, 'one_time',
 (now() at time zone 'Asia/Kolkata')::date + 16, null, null, '10:40','11:40')), 1,
 'a one-time booking checks the actual nearest previous visit');

reset role;
create temporary table travel_series_start as
select (now() at time zone 'Asia/Kolkata')::date + 50
  + ((1 - extract(isodow from (now() at time zone 'Asia/Kolkata')::date + 50)::integer + 7) % 7) as day;
grant select on travel_series_start to authenticated;
insert into public.customer_bookings
 (customer_id, address_id, cook_id, cook_name, party_size, schedule_type, service_date, start_time, end_time, assignment_mode)
values
 ('f1000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000005','f1000000-0000-4000-8000-000000000008','Travel Cook',2,'one_time',(select day + 35 from travel_series_start),'09:00','10:00','choose'),
 ('f1000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000007','f1000000-0000-4000-8000-000000000008','Travel Cook',2,'one_time',(select day + 36 from travel_series_start),'12:00','13:00','choose');
set local role service_role;
select public.update_locality_travel_time('f1000000-0000-4000-8000-000000000003','f1000000-0000-4000-8000-000000000003',24,'f1000000-0000-4000-8000-000000000002');
reset role;
set local role authenticated;
select is((select count(*)::int from public.find_available_cooks(
 'f1000000-0000-4000-8000-000000000006', null, 'recurring', null,
 (select day from travel_series_start), array[1,2,3,4,5]::smallint[], '10:30','11:30')), 1,
 'a recurring schedule can fit travel to future one-time visits beyond 28 days');
reset role;
set local role service_role;
select public.update_locality_travel_time('f1000000-0000-4000-8000-000000000003','f1000000-0000-4000-8000-000000000003',25,'f1000000-0000-4000-8000-000000000002');
reset role;
set local role authenticated;
select is((select count(*)::int from public.find_available_cooks(
 'f1000000-0000-4000-8000-000000000006', null, 'recurring', null,
 (select day from travel_series_start), array[1,2,3,4,5]::smallint[], '10:30','11:30')), 0,
 'a recurring schedule rejects infeasible travel beyond 28 days');
reset role;
set local role service_role;
select public.update_locality_travel_time('f1000000-0000-4000-8000-000000000003','f1000000-0000-4000-8000-000000000003',24,'f1000000-0000-4000-8000-000000000002');
select public.update_locality_travel_time('f1000000-0000-4000-8000-000000000003','f1000000-0000-4000-8000-000000000004',25,'f1000000-0000-4000-8000-000000000002');
reset role;
set local role authenticated;
select is((select count(*)::int from public.find_available_cooks(
 'f1000000-0000-4000-8000-000000000006', null, 'recurring', null,
 (select day from travel_series_start), array[1,2,3,4,5]::smallint[], '10:30','11:30')), 0,
 'a recurring schedule rejects an infeasible next visit');

reset role;
update public.customer_bookings set start_time = '08:00', end_time = '09:00'
where customer_id = 'f1000000-0000-4000-8000-000000000001'
  and service_date = (select day + 35 from travel_series_start);
insert into public.customer_bookings
 (customer_id, address_id, cook_id, cook_name, party_size, schedule_type, service_date, start_time, end_time, assignment_mode)
values ('f1000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000007',
 'f1000000-0000-4000-8000-000000000008','Travel Cook',2,'one_time',
 (select day + 35 from travel_series_start),'09:30','10:00','choose');
set local role service_role;
select public.update_locality_travel_time('f1000000-0000-4000-8000-000000000003','f1000000-0000-4000-8000-000000000003',200,'f1000000-0000-4000-8000-000000000002');
select public.update_locality_travel_time('f1000000-0000-4000-8000-000000000003','f1000000-0000-4000-8000-000000000004',24,'f1000000-0000-4000-8000-000000000002');
select public.update_locality_travel_time('f1000000-0000-4000-8000-000000000004','f1000000-0000-4000-8000-000000000003',24,'f1000000-0000-4000-8000-000000000002');
reset role;
set local role authenticated;
select is((select count(*)::int from public.find_available_cooks(
 'f1000000-0000-4000-8000-000000000006', null, 'recurring', null,
 (select day from travel_series_start), array[1,2,3,4,5]::smallint[], '10:30','11:30')), 1,
 'a recurring request checks the actual nearest visit on one-time booking dates');

reset role;
insert into public.customer_bookings
 (id, customer_id, address_id, cook_id, cook_name, party_size, schedule_type,
  subscription_start_date, weekdays, start_time, end_time, assignment_mode)
values
 ('f1000000-0000-4000-8000-000000000012','f1000000-0000-4000-8000-000000000001',
  'f1000000-0000-4000-8000-000000000005','f1000000-0000-4000-8000-000000000008',
  'Travel Cook',2,'recurring',(select day from travel_series_start),
  array[1,2,3,4,5]::smallint[],'08:00','09:00','choose'),
 ('f1000000-0000-4000-8000-000000000013','f1000000-0000-4000-8000-000000000001',
  'f1000000-0000-4000-8000-000000000007','f1000000-0000-4000-8000-000000000008',
  'Travel Cook',2,'recurring',(select day from travel_series_start),
  array[1,2,3,4,5]::smallint[],'09:30','10:00','choose');
set local role authenticated;
select is((select count(*)::int from public.find_available_cooks(
 'f1000000-0000-4000-8000-000000000006', null, 'recurring', null,
 (select day from travel_series_start), array[1,2,3,4,5]::smallint[], '10:30','11:30')), 1,
 'a nearer recurring visit covering every shared weekday prevents a false travel rejection');
reset role;
update public.customer_bookings set subscription_start_date = (select day + 7 from travel_series_start)
where id = 'f1000000-0000-4000-8000-000000000013';
set local role authenticated;
select is((select count(*)::int from public.find_available_cooks(
 'f1000000-0000-4000-8000-000000000006', null, 'recurring', null,
 (select day from travel_series_start), array[1,2,3,4,5]::smallint[], '10:30','11:30')), 0,
 'a later-starting recurring visit cannot hide an earlier infeasible occurrence');
reset role;
delete from public.customer_bookings
where id = 'f1000000-0000-4000-8000-000000000013';
insert into public.customer_bookings
 (id, customer_id, address_id, cook_id, cook_name, party_size, schedule_type,
  subscription_start_date, weekdays, start_time, end_time, assignment_mode)
values
 ('f1000000-0000-4000-8000-000000000013','f1000000-0000-4000-8000-000000000001',
  'f1000000-0000-4000-8000-000000000007','f1000000-0000-4000-8000-000000000008',
  'Travel Cook',2,'recurring',(select day from travel_series_start),
  array[1,2,3,4]::smallint[],'09:30','10:00','choose');
set local role authenticated;
select is((select count(*)::int from public.find_available_cooks(
 'f1000000-0000-4000-8000-000000000006', null, 'recurring', null,
 (select day from travel_series_start), array[1,2,3,4,5]::smallint[], '10:30','11:30')), 0,
 'a nearer series missing a shared weekday cannot hide an infeasible occurrence');
reset role;
delete from public.customer_bookings
where id = 'f1000000-0000-4000-8000-000000000013';
insert into public.customer_bookings
 (id, customer_id, address_id, cook_id, cook_name, party_size, schedule_type,
  subscription_start_date, weekdays, start_time, end_time, assignment_mode)
values
 ('f1000000-0000-4000-8000-000000000013','f1000000-0000-4000-8000-000000000001',
  'f1000000-0000-4000-8000-000000000007','f1000000-0000-4000-8000-000000000008',
  'Travel Cook',2,'recurring',(select day from travel_series_start),
  array[1,2,3,4,5]::smallint[],'09:30','10:00','choose');
set local role service_role;
select public.update_locality_travel_time('f1000000-0000-4000-8000-000000000004','f1000000-0000-4000-8000-000000000003',25,'f1000000-0000-4000-8000-000000000002');
reset role;
set local role authenticated;
select is((select count(*)::int from public.find_available_cooks(
 'f1000000-0000-4000-8000-000000000006', null, 'recurring', null,
 (select day from travel_series_start), array[1,2,3,4,5]::smallint[], '10:30','11:30')), 0,
 'the nearer recurring visit must itself have a feasible travel gap');

reset role;
set local role service_role;
select public.update_locality_travel_time('f1000000-0000-4000-8000-000000000004','f1000000-0000-4000-8000-000000000003',null,'f1000000-0000-4000-8000-000000000002');
reset role;
set local role authenticated;
select is((select count(*)::int from public.find_available_cooks(
 'f1000000-0000-4000-8000-000000000006', null, 'recurring', null,
 (select day from travel_series_start), array[1,2,3,4,5]::smallint[], '10:30','11:30')), 0,
 'an unknown route from the nearer recurring visit is rejected');

reset role;
delete from public.customer_bookings
where id in ('f1000000-0000-4000-8000-000000000012', 'f1000000-0000-4000-8000-000000000013');
create temporary table monthly_series_start as
select min(day)::date as day
from generate_series(
  (now() at time zone 'Asia/Kolkata')::date + 100,
  (now() at time zone 'Asia/Kolkata')::date + 465,
  interval '1 day'
) as day
where extract(day from day) = 31;
grant select on monthly_series_start to authenticated;
insert into public.customer_bookings
 (id, customer_id, address_id, cook_id, cook_name, party_size, schedule_type,
  subscription_start_date, weekdays, start_time, end_time, assignment_mode)
values
 ('f1000000-0000-4000-8000-000000000012','f1000000-0000-4000-8000-000000000001',
  'f1000000-0000-4000-8000-000000000005','f1000000-0000-4000-8000-000000000008',
  'Travel Cook',2,'recurring',(select day from monthly_series_start),null,'08:00','09:00','choose'),
 ('f1000000-0000-4000-8000-000000000013','f1000000-0000-4000-8000-000000000001',
  'f1000000-0000-4000-8000-000000000007','f1000000-0000-4000-8000-000000000008',
  'Travel Cook',2,'recurring',(select day from monthly_series_start),null,'09:30','10:00','choose');
set local role service_role;
select public.update_locality_travel_time('f1000000-0000-4000-8000-000000000004','f1000000-0000-4000-8000-000000000003',24,'f1000000-0000-4000-8000-000000000002');
reset role;
set local role authenticated;
select is((select count(*)::int from public.find_available_cooks(
 'f1000000-0000-4000-8000-000000000006', null, 'recurring', null,
 (select day from monthly_series_start), null, '10:30','11:30')), 1,
 'monthly recurring neighbours with the same anchor remain aligned in shorter months');
reset role;
update public.customer_bookings set subscription_start_date = (select day - 1 from monthly_series_start)
where id = 'f1000000-0000-4000-8000-000000000013';
set local role authenticated;
select is((select count(*)::int from public.find_available_cooks(
 'f1000000-0000-4000-8000-000000000006', null, 'recurring', null,
 (select day from monthly_series_start), null, '10:30','11:30')), 0,
 'a nearer monthly series with a different anchor cannot hide uncovered months');

reset role;
set local role service_role;
select public.update_locality_travel_time('f1000000-0000-4000-8000-000000000003','f1000000-0000-4000-8000-000000000004',null,'f1000000-0000-4000-8000-000000000002');
select public.update_locality_travel_time('f1000000-0000-4000-8000-000000000004','f1000000-0000-4000-8000-000000000003',null,'f1000000-0000-4000-8000-000000000002');
reset role;
set local role authenticated;
select is((select count(*)::int from public.find_available_cooks(
 'f1000000-0000-4000-8000-000000000006', null, 'one_time',
 (now() at time zone 'Asia/Kolkata')::date + 10, null, null, '13:30','14:00')), 0,
 'unknown direction after a previous visit is rejected');

select * from finish();
rollback;
