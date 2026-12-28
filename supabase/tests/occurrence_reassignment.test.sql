begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

insert into auth.users (id, email, raw_user_meta_data) values
 ('a4000000-0000-4000-8000-000000000001','occurrence-customer@example.test','{"account_type":"customer","full_name":"Occurrence Customer"}'),
 ('a4000000-0000-4000-8000-000000000002','occurrence-admin@example.test','{}'),
 ('a4000000-0000-4000-8000-000000000003','occurrence-cook-a@example.test','{}'),
 ('a4000000-0000-4000-8000-000000000004','occurrence-cook-b@example.test','{}');
insert into public.service_areas (id, name, city, state, postal_codes, is_active)
values ('a4000000-0000-4000-8000-000000000005','Occurrence Area','Pune','Maharashtra',array['454535'],true);
insert into public.customer_addresses
 (id,user_id,label,address_line_1,city,state,postal_code,service_area_id)
values
 ('a4000000-0000-4000-8000-000000000006','a4000000-0000-4000-8000-000000000001','Home','1 Test Street','Pune','Maharashtra','454535','a4000000-0000-4000-8000-000000000005'),
 ('a4000000-0000-4000-8000-000000000007','a4000000-0000-4000-8000-000000000001','Work','2 Test Street','Pune','Maharashtra','454535','a4000000-0000-4000-8000-000000000005');
insert into public.cook_profiles
 (id,display_name,supported_cuisines,can_cook_non_veg,service_postal_codes,available_weekdays,
  available_from,available_to,evening_available_from,evening_available_to,is_active)
values
 ('a4000000-0000-4000-8000-000000000003','Original Cook',array['North Indian'],true,array['454535'],array[1,2,3,4,5,6,7]::smallint[],'08:00','14:00','16:00','18:00',true),
 ('a4000000-0000-4000-8000-000000000004','Replacement Cook',array['North Indian'],true,array['454535'],array[1,2,3,4,5,6,7]::smallint[],'08:00','14:00','16:00','18:00',true);
insert into public.cook_profiles
 (display_name,supported_cuisines,can_cook_non_veg,service_postal_codes,available_weekdays,available_from,available_to,is_active)
select 'Occurrence Helper ' || n,array['North Indian'],n <= 2,array['454535'],
 array[1,2,3,4,5,6,7]::smallint[],'08:00','20:00',true from generate_series(1,10) n;
insert into public.cook_service_areas (cook_id,service_area_id) values
 ('a4000000-0000-4000-8000-000000000003','a4000000-0000-4000-8000-000000000005'),
 ('a4000000-0000-4000-8000-000000000004','a4000000-0000-4000-8000-000000000005');
update public.cook_profiles set primary_service_area_id = 'a4000000-0000-4000-8000-000000000005'
where id in ('a4000000-0000-4000-8000-000000000003','a4000000-0000-4000-8000-000000000004');
insert into public.cook_documents (cook_id,kind,object_path,status)
select cook,kind,cook::text || '/' || kind,'approved'
from unnest(array['a4000000-0000-4000-8000-000000000003','a4000000-0000-4000-8000-000000000004']::uuid[]) as cook,
 unnest(array['identity','address','police','photo']) as kind;
create temporary table occurrence_date as
select (now() at time zone 'Asia/Kolkata')::date + 14
 + ((1 - extract(isodow from (now() at time zone 'Asia/Kolkata')::date + 14)::integer + 7) % 7) as day;
grant select on occurrence_date to authenticated, service_role;
insert into public.customer_bookings
 (id,customer_id,address_id,cook_id,cook_name,party_size,schedule_type,subscription_start_date,
  weekdays,start_time,end_time,assignment_mode)
values ('a4000000-0000-4000-8000-000000000008','a4000000-0000-4000-8000-000000000001',
 'a4000000-0000-4000-8000-000000000006','a4000000-0000-4000-8000-000000000003',
 'Original Cook',2,'recurring',(select day from occurrence_date),
 array[1,2,3,4,5]::smallint[],'10:30','11:30','choose');
insert into public.booking_visits (booking_id,service_date)
values ('a4000000-0000-4000-8000-000000000008',(select day from occurrence_date));

select ok(not has_function_privilege('authenticated',
 'public.reassign_booking_occurrence(uuid,date,uuid,uuid,text)','execute'),
 'reassignment is unavailable to ordinary authenticated users');
set local role service_role;
select lives_ok($$ select public.reassign_booking_occurrence(
 'a4000000-0000-4000-8000-000000000008',(select day from occurrence_date),
 'a4000000-0000-4000-8000-000000000004','a4000000-0000-4000-8000-000000000002','Coverage') $$,
 'an eligible replacement can be assigned');
reset role;
select is((select cook_id from public.customer_bookings where id = 'a4000000-0000-4000-8000-000000000008'),
 'a4000000-0000-4000-8000-000000000003'::uuid,'series cook is unchanged');
select is(public.occurrence_assigned_cook('a4000000-0000-4000-8000-000000000008',(select day from occurrence_date)),
 'a4000000-0000-4000-8000-000000000004'::uuid,'only the selected date has the replacement');
select is(public.occurrence_assigned_cook('a4000000-0000-4000-8000-000000000008',(select day + 1 from occurrence_date)),
 'a4000000-0000-4000-8000-000000000003'::uuid,'the next occurrence keeps its original cook');
select is((select count(*)::int from public.booking_occurrence_assignment_audit
 where reason = 'Coverage' and previous_status = 'original' and new_status = 'reassigned'
 and actor_id = 'a4000000-0000-4000-8000-000000000002'), 1,'the decision is audited');

select set_config('request.jwt.claim.sub','a4000000-0000-4000-8000-000000000001',true);
set local role authenticated;
select is((select count(*)::int from public.find_available_cooks(
 'a4000000-0000-4000-8000-000000000006',null,'one_time',
 (select day from occurrence_date),null,null,'11:35','12:35')
 where id = 'a4000000-0000-4000-8000-000000000004'),0,
 'the replacement cannot be assigned again without the travel buffer');
select is((select count(*)::int from public.find_available_cooks(
 'a4000000-0000-4000-8000-000000000006',null,'one_time',
 (select day from occurrence_date),null,null,'11:36','12:36')
 where id = 'a4000000-0000-4000-8000-000000000004'),1,
 'the replacement remains available when the same-address buffer fits');
reset role;
insert into public.customer_bookings
 (customer_id,address_id,cook_id,cook_name,party_size,schedule_type,service_date,start_time,end_time,assignment_mode)
values ('a4000000-0000-4000-8000-000000000001','a4000000-0000-4000-8000-000000000007',
 'a4000000-0000-4000-8000-000000000003','Original Cook',2,'one_time',
 (select day from occurrence_date),'08:00','09:00','choose');
set local role authenticated;
select is((select count(*)::int from public.find_available_cooks(
 'a4000000-0000-4000-8000-000000000006',null,'one_time',
 (select day from occurrence_date),null,null,'11:36','12:36')
 where id = 'a4000000-0000-4000-8000-000000000003'),0,
 'a reassigned-away visit cannot hide an unknown route from the actual previous visit');
reset role;
set local role service_role;
select public.update_locality_travel_time('a4000000-0000-4000-8000-000000000005',
 'a4000000-0000-4000-8000-000000000005',24,'a4000000-0000-4000-8000-000000000002');
reset role;
set local role authenticated;
select is((select count(*)::int from public.find_available_cooks(
 'a4000000-0000-4000-8000-000000000006',null,'one_time',
 (select day from occurrence_date),null,null,'11:36','12:36')
 where id = 'a4000000-0000-4000-8000-000000000003'),1,
 'the original cook remains available when travel from the actual previous visit fits');
reset role;
set local role service_role;
select public.update_locality_travel_time('a4000000-0000-4000-8000-000000000005',
 'a4000000-0000-4000-8000-000000000005',null,'a4000000-0000-4000-8000-000000000002');
reset role;
delete from public.customer_bookings
where cook_id = 'a4000000-0000-4000-8000-000000000003'
  and schedule_type = 'one_time' and service_date = (select day from occurrence_date);
insert into public.customer_bookings
 (customer_id,address_id,cook_id,cook_name,party_size,schedule_type,service_date,start_time,end_time,assignment_mode)
values ('a4000000-0000-4000-8000-000000000001','a4000000-0000-4000-8000-000000000007',
 'a4000000-0000-4000-8000-000000000003','Original Cook',2,'one_time',
 (select day from occurrence_date),'13:00','14:00','choose');
set local role authenticated;
select is((select count(*)::int from public.find_available_cooks(
 'a4000000-0000-4000-8000-000000000006',null,'one_time',
 (select day from occurrence_date),null,null,'09:24','10:24')
 where id = 'a4000000-0000-4000-8000-000000000003'),0,
 'a reassigned-away visit cannot hide an unknown route to the actual next visit');
reset role;
set local role service_role;
select public.update_locality_travel_time('a4000000-0000-4000-8000-000000000005',
 'a4000000-0000-4000-8000-000000000005',24,'a4000000-0000-4000-8000-000000000002');
reset role;
set local role authenticated;
select is((select count(*)::int from public.find_available_cooks(
 'a4000000-0000-4000-8000-000000000006',null,'one_time',
 (select day from occurrence_date),null,null,'09:24','10:24')
 where id = 'a4000000-0000-4000-8000-000000000003'),1,
 'the original cook remains available when travel to the actual next visit fits');
reset role;
set local role service_role;
select public.update_locality_travel_time('a4000000-0000-4000-8000-000000000005',
 'a4000000-0000-4000-8000-000000000005',null,'a4000000-0000-4000-8000-000000000002');
reset role;

select set_config('request.jwt.claim.sub','a4000000-0000-4000-8000-000000000003',true);
set local role authenticated;
select is((select count(*)::int from public.booking_visits where booking_id = 'a4000000-0000-4000-8000-000000000008'),
 0,'original cook cannot read the reassigned visit');
select throws_ok($$ select public.verify_cook_booking_visit_otp(
 'a4000000-0000-4000-8000-000000000008',(select day from occurrence_date),'start','123456') $$,
 'P0001','Booking not found or unavailable','original cook cannot operate the reassigned visit');
select is(public.verify_cook_booking_visit_otp(
 'a4000000-0000-4000-8000-000000000008',(select day + 1 from occurrence_date),'start','123456'),
 'visit_not_prepared','original cook remains authorized for other occurrences');
reset role;
select set_config('request.jwt.claim.sub','a4000000-0000-4000-8000-000000000004',true);
set local role authenticated;
select is((select count(*)::int from public.booking_visits where booking_id = 'a4000000-0000-4000-8000-000000000008'),
 1,'replacement cook can read the assigned visit');
select is(public.verify_cook_booking_visit_otp(
 'a4000000-0000-4000-8000-000000000008',(select day from occurrence_date),'start','123456'),
 'visit_not_started','replacement cook is authorized for the assigned visit');
select throws_ok($$ select public.verify_cook_booking_visit_otp(
 'a4000000-0000-4000-8000-000000000008',(select day + 1 from occurrence_date),'start','123456') $$,
 'P0001','Booking not found or unavailable','replacement cook cannot operate another date');
reset role;
update public.booking_visits set started_at = now() - interval '1 minute'
where booking_id = 'a4000000-0000-4000-8000-000000000008' and service_date = (select day from occurrence_date);
insert into public.booking_visit_codes (visit_id,end_otp)
select id,'654321' from public.booking_visits
where booking_id = 'a4000000-0000-4000-8000-000000000008' and service_date = (select day from occurrence_date);
update public.cook_payout_visit_policy set linked_visits_from = now() - interval '1 day';
set local role authenticated;
select is(public.verify_cook_booking_visit_otp(
 'a4000000-0000-4000-8000-000000000008',(select day from occurrence_date),'end','654321'),
 'visit_completed','replacement cook can complete the assigned visit');
select is((select count(*)::int from public.my_completed_cook_visits()
 where booking_id = 'a4000000-0000-4000-8000-000000000008'),1,
 'the completed visit belongs to the replacement cook');
reset role;
select is((select completed_by_cook_id from public.booking_visits
 where booking_id = 'a4000000-0000-4000-8000-000000000008' and service_date = (select day from occurrence_date)),
 'a4000000-0000-4000-8000-000000000004'::uuid,'completion records the actual cook');
select set_config('request.jwt.claim.sub','a4000000-0000-4000-8000-000000000003',true);
set local role authenticated;
select is((select count(*)::int from public.my_completed_cook_visits()
 where booking_id = 'a4000000-0000-4000-8000-000000000008'),0,
 'the original cook cannot claim the completed reassigned visit');
reset role;
set local role service_role;
select throws_ok($$ select public.record_confirmed_cook_payout_for_visits(
 'a4000000-0000-4000-8000-000000000003',100,'Test','Bank reference','a4000000-0000-4000-8000-000000000002',
 array[(select id from public.booking_visits where booking_id = 'a4000000-0000-4000-8000-000000000008'
   and service_date = (select day from occurrence_date))],true) $$,
 'P0001','One or more visits cannot be included in this payout','the original cook cannot be paid for the reassigned visit');
select lives_ok($$ select public.record_confirmed_cook_payout_for_visits(
 'a4000000-0000-4000-8000-000000000004',100,'Test','Bank reference','a4000000-0000-4000-8000-000000000002',
 array[(select id from public.booking_visits where booking_id = 'a4000000-0000-4000-8000-000000000008'
   and service_date = (select day from occurrence_date))],true) $$,
 'the actual cook can be paid for the reassigned visit');
select throws_ok($$ select public.record_confirmed_cook_payout_for_visits(
 'a4000000-0000-4000-8000-000000000004',100,'Duplicate','Bank reference','a4000000-0000-4000-8000-000000000002',
 array[(select id from public.booking_visits where booking_id = 'a4000000-0000-4000-8000-000000000008'
   and service_date = (select day from occurrence_date))],true) $$,
 'P0001','One or more visits cannot be included in this payout','the same completed visit cannot be paid twice');
reset role;

insert into public.cook_leave_requests
 (cook_id,leave_date,start_time,end_time,full_day,reason,status,reviewed_at,reviewed_by)
values ('a4000000-0000-4000-8000-000000000004',(select day + 1 from occurrence_date),
 '00:00','24:00',true,'Leave','approved',now(),'a4000000-0000-4000-8000-000000000002');
set local role service_role;
select throws_ok($$ select public.reassign_booking_occurrence(
 'a4000000-0000-4000-8000-000000000008',(select day + 1 from occurrence_date),
 'a4000000-0000-4000-8000-000000000004','a4000000-0000-4000-8000-000000000002','Coverage') $$,
 'P0001','The replacement cook is not eligible or available','approved leave prevents reassignment');
reset role;
insert into public.customer_bookings
 (customer_id,address_id,cook_id,cook_name,party_size,schedule_type,service_date,start_time,end_time,assignment_mode)
values ('a4000000-0000-4000-8000-000000000001','a4000000-0000-4000-8000-000000000007',
 'a4000000-0000-4000-8000-000000000004','Replacement Cook',2,'one_time',
 (select day + 2 from occurrence_date),'09:00','10:00','choose');
set local role service_role;
select throws_ok($$ select public.reassign_booking_occurrence(
 'a4000000-0000-4000-8000-000000000008',(select day + 2 from occurrence_date),
 'a4000000-0000-4000-8000-000000000004','a4000000-0000-4000-8000-000000000002','Coverage') $$,
 'P0001','The replacement cook is not eligible or available','unknown travel prevents reassignment');
reset role;
update public.cook_documents set expires_on = (select day + 2 from occurrence_date)
where cook_id = 'a4000000-0000-4000-8000-000000000004' and kind = 'police';
set local role service_role;
select throws_ok($$ select public.reassign_booking_occurrence(
 'a4000000-0000-4000-8000-000000000008',(select day + 3 from occurrence_date),
 'a4000000-0000-4000-8000-000000000004','a4000000-0000-4000-8000-000000000002','Coverage') $$,
 'P0001','The replacement cook is not eligible or available','documents expiring before the occurrence prevent reassignment');
select throws_ok($$ select public.reassign_booking_occurrence(
 'a4000000-0000-4000-8000-000000000008',(select day + 3 from occurrence_date),
 'a4000000-0000-4000-8000-000000000099','a4000000-0000-4000-8000-000000000002','Coverage') $$,
 'P0001','The replacement cook is not eligible or available','an unknown replacement cannot be assigned');
reset role;
update public.cook_documents set expires_on = null
where cook_id = 'a4000000-0000-4000-8000-000000000004' and kind = 'police';
set local role service_role;
select lives_ok($$ select public.reassign_booking_occurrence(
 'a4000000-0000-4000-8000-000000000008',(select day + 4 from occurrence_date),
 'a4000000-0000-4000-8000-000000000004','a4000000-0000-4000-8000-000000000002','Temporary coverage') $$,
 'another occurrence can be reassigned independently');
select lives_ok($$ select public.reassign_booking_occurrence(
 'a4000000-0000-4000-8000-000000000008',(select day + 4 from occurrence_date),
 'a4000000-0000-4000-8000-000000000003','a4000000-0000-4000-8000-000000000002','Original cook available') $$,
 'an occurrence can be reassigned back to its original cook');
reset role;
select is((select count(*)::int from public.booking_occurrence_assignment_audit
 where service_date = (select day + 4 from occurrence_date)
 and original_cook_id = 'a4000000-0000-4000-8000-000000000003'
 and previous_cook_id = 'a4000000-0000-4000-8000-000000000004'
 and new_cook_id = 'a4000000-0000-4000-8000-000000000003'
 and previous_status = 'reassigned' and new_status = 'original'
 and reason = 'Original cook available'
 and actor_id = 'a4000000-0000-4000-8000-000000000002'), 1,
 'returning to the original cook records the full state transition');
select is(public.occurrence_assigned_cook('a4000000-0000-4000-8000-000000000008',(select day + 4 from occurrence_date)),
 'a4000000-0000-4000-8000-000000000003'::uuid,'the restored occurrence belongs to the original cook');
select is((select completed_by_cook_id from public.booking_visits
 where booking_id = 'a4000000-0000-4000-8000-000000000008' and service_date = (select day from occurrence_date)),
 'a4000000-0000-4000-8000-000000000004'::uuid,
 'reassigning another occurrence does not change completed-visit attribution');
select * from finish();
rollback;
