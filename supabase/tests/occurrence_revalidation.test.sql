begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

insert into auth.users (id,email,raw_user_meta_data) values
 ('c1500000-0000-4000-8000-000000000001','task15-customer@example.test','{"account_type":"customer","full_name":"Test"}'),
 ('c1500000-0000-4000-8000-000000000002','task15-admin@example.test','{}'),
 ('c1500000-0000-4000-8000-000000000003','task15-cook-a@example.test','{}'),
 ('c1500000-0000-4000-8000-000000000004','task15-cook-b@example.test','{}');
insert into public.service_areas (id,name,city,state,postal_codes,is_active)
values ('c1500000-0000-4000-8000-000000000005','Task 15 Area','Pune','Maharashtra',array['454539'],true);
insert into public.customer_addresses (id,user_id,label,address_line_1,city,state,postal_code,service_area_id)
values ('c1500000-0000-4000-8000-000000000006','c1500000-0000-4000-8000-000000000001',
 'Home','Test street','Pune','Maharashtra','454539','c1500000-0000-4000-8000-000000000005');
insert into public.cook_profiles
 (id,display_name,supported_cuisines,can_cook_non_veg,service_postal_codes,available_weekdays,
  available_from,available_to,evening_available_from,evening_available_to,is_active)
values
 ('c1500000-0000-4000-8000-000000000003','Task 15 A',array['North Indian'],true,array['454539'],
  array[1,2,3,4,5,6,7]::smallint[],'08:00','14:00','16:00','18:00',true),
 ('c1500000-0000-4000-8000-000000000004','Task 15 B',array['North Indian'],true,array['454539'],
  array[1,2,3,4,5,6,7]::smallint[],'08:00','14:00','16:00','18:00',true);
insert into public.cook_profiles
 (display_name,supported_cuisines,can_cook_non_veg,service_postal_codes,available_weekdays,available_from,available_to,is_active)
select 'Task 15 Helper ' || n,array['North Indian'],true,array['454539'],
 array[1,2,3,4,5,6,7]::smallint[],'08:00','20:00',true from generate_series(1,10) n;
insert into public.cook_service_areas (cook_id,service_area_id)
select cook,'c1500000-0000-4000-8000-000000000005'
from unnest(array['c1500000-0000-4000-8000-000000000003','c1500000-0000-4000-8000-000000000004']::uuid[]) cook;
update public.cook_profiles set primary_service_area_id='c1500000-0000-4000-8000-000000000005'
where id in ('c1500000-0000-4000-8000-000000000003','c1500000-0000-4000-8000-000000000004');
insert into public.cook_documents (cook_id,kind,object_path,status)
select cook,kind,cook::text || '/task15/' || kind,'approved'
from unnest(array['c1500000-0000-4000-8000-000000000003','c1500000-0000-4000-8000-000000000004']::uuid[]) cook,
 unnest(array['identity','address','police','photo']) kind;
create temporary table task15_dates as
select (now() at time zone 'Asia/Kolkata')::date + 5 as visit_day,
 (now() at time zone 'Asia/Kolkata')::date + 20 as legacy_day;
grant select on task15_dates to service_role;
insert into public.customer_bookings
 (id,customer_id,address_id,cook_id,cook_name,party_size,schedule_type,subscription_start_date,
  weekdays,start_time,end_time,assignment_mode)
values
 ('c1500000-0000-4000-8000-000000000007','c1500000-0000-4000-8000-000000000001',
  'c1500000-0000-4000-8000-000000000006','c1500000-0000-4000-8000-000000000003',
  'Task 15 A',2,'recurring',(select visit_day from task15_dates),
  array[1,2,3,4,5,6,7]::smallint[],'09:00','10:00','choose'),
 ('c1500000-0000-4000-8000-000000000008','c1500000-0000-4000-8000-000000000001',
  'c1500000-0000-4000-8000-000000000006','c1500000-0000-4000-8000-000000000003',
  'Task 15 A',2,'recurring',(select legacy_day from task15_dates),
  array[1,2,3,4,5,6,7]::smallint[],'09:00','10:00','choose');
select set_config('request.jwt.claim.sub','c1500000-0000-4000-8000-000000000002',true);
select set_config('rasoigo.occurrence_event_reason','Fixture',true);
insert into public.booking_occurrences (id,booking_id,service_date,start_time,end_time,status,assigned_cook_id) values
 ('c1500000-0000-4000-8000-000000000009','c1500000-0000-4000-8000-000000000007',
  (select visit_day from task15_dates),'09:00','10:00','scheduled','c1500000-0000-4000-8000-000000000003'),
 ('c1500000-0000-4000-8000-000000000010','c1500000-0000-4000-8000-000000000007',
  (select visit_day from task15_dates),'11:00','12:00','planned',null);

select ok(not has_function_privilege('authenticated',
 'public.reassign_assigned_booking_occurrence(uuid,uuid,date,uuid,uuid,uuid,text)','execute'),
 'only the service role may reassign an occurrence');
select ok(not has_function_privilege('authenticated',
 'public.admin_occurrence_revalidation_exceptions()','execute'),'revalidation exceptions are admin-only');
select throws_ok($$ insert into public.booking_occurrence_assignments
 (booking_id,service_date,original_cook_id,assigned_cook_id,status)
 values ('c1500000-0000-4000-8000-000000000007',(select visit_day from task15_dates),
 'c1500000-0000-4000-8000-000000000003','c1500000-0000-4000-8000-000000000004','reassigned') $$,
 'P0001','Individual visits exist for this booking; use occurrence assignment',
 'legacy assignment insert is blocked');
set local role service_role;
select throws_ok($$ select public.reassign_booking_occurrence(
 'c1500000-0000-4000-8000-000000000007',(select visit_day from task15_dates),
 'c1500000-0000-4000-8000-000000000004','c1500000-0000-4000-8000-000000000002','Coverage') $$,
 'P0001','Individual visits exist for this booking; use occurrence assignment',
 'legacy reassignment RPC is blocked');
reset role;
savepoint legacy_assignment_guard;
insert into public.booking_occurrence_assignments
 (booking_id,service_date,original_cook_id,assigned_cook_id,status)
values ('c1500000-0000-4000-8000-000000000008',(select legacy_day from task15_dates),
 'c1500000-0000-4000-8000-000000000003','c1500000-0000-4000-8000-000000000004','reassigned');
insert into public.booking_occurrences (id,booking_id,service_date,start_time,end_time)
values ('c1500000-0000-4000-8000-000000000011','c1500000-0000-4000-8000-000000000008',
 (select legacy_day from task15_dates),'09:00','10:00');
select ok(public.legacy_parent_reservation_required('c1500000-0000-4000-8000-000000000008',(select legacy_day from task15_dates)),
 'a mixed booking with legacy assignments retains its parent reservation');
select throws_ok($$ update public.booking_occurrence_assignments set
 assigned_cook_id='c1500000-0000-4000-8000-000000000003',status='original'
 where booking_id='c1500000-0000-4000-8000-000000000008' $$,
 'P0001','Individual visits exist for this booking; use occurrence assignment',
 'existing legacy assignments cannot be updated');
select throws_ok($$ delete from public.booking_occurrence_assignments
 where booking_id='c1500000-0000-4000-8000-000000000008' $$,
 'P0001','Individual visits exist for this booking; use occurrence assignment',
 'existing legacy assignments cannot be deleted');
rollback to savepoint legacy_assignment_guard;
savepoint legacy_audit_guard;
insert into public.booking_occurrence_assignment_audit
 (booking_id,service_date,original_cook_id,previous_cook_id,new_cook_id,previous_status,new_status,reason,actor_id)
values ('c1500000-0000-4000-8000-000000000008',(select legacy_day from task15_dates),
 'c1500000-0000-4000-8000-000000000003','c1500000-0000-4000-8000-000000000003',
 'c1500000-0000-4000-8000-000000000004','original','reassigned','Historical test',
 'c1500000-0000-4000-8000-000000000002');
insert into public.booking_occurrences (id,booking_id,service_date,start_time,end_time)
values ('c1500000-0000-4000-8000-000000000011','c1500000-0000-4000-8000-000000000008',
 (select legacy_day from task15_dates),'09:00','10:00');
select ok(public.legacy_parent_reservation_required('c1500000-0000-4000-8000-000000000008',(select legacy_day from task15_dates)),
 'legacy assignment audit alone conservatively retains the parent');
rollback to savepoint legacy_audit_guard;
savepoint legacy_exception_guard;
insert into public.recurring_occurrence_exceptions (booking_id,service_date,cook_id,reason,status)
values ('c1500000-0000-4000-8000-000000000008',(select legacy_day from task15_dates),
 'c1500000-0000-4000-8000-000000000003','Historical test','open');
insert into public.booking_occurrences (id,booking_id,service_date,start_time,end_time)
values ('c1500000-0000-4000-8000-000000000011','c1500000-0000-4000-8000-000000000008',
 (select legacy_day from task15_dates),'09:00','10:00');
select ok(public.legacy_parent_reservation_required('c1500000-0000-4000-8000-000000000008',(select legacy_day from task15_dates)),
 'an open legacy exception conservatively retains the parent');
rollback to savepoint legacy_exception_guard;
select ok(public.legacy_parent_reservation_required(
 'c1500000-0000-4000-8000-000000000007',(select visit_day + 1 from task15_dates)),
 'an unrepresented recurring date retains its parent reservation');
select ok(public.legacy_parent_reservation_required(
 'c1500000-0000-4000-8000-000000000007',null),
 'an open-ended recurring search retains an unproven parent schedule');
savepoint unrepresented_date_guard;
insert into public.booking_occurrences (id,booking_id,service_date,start_time,end_time)
values ('c1500000-0000-4000-8000-000000000011','c1500000-0000-4000-8000-000000000008',
 (select visit_day + 1 from task15_dates),'09:00','10:00');
set local role service_role;
select is((select count(*)::int from public.find_available_cooks_for_occurrence(
 'c1500000-0000-4000-8000-000000000008','c1500000-0000-4000-8000-000000000011')
 where id='c1500000-0000-4000-8000-000000000003'),0,
 'an unrepresented recurring date still blocks a conflicting assignment');
reset role;
rollback to savepoint unrepresented_date_guard;
set local role service_role;
select is((select count(*)::int from public.find_available_cooks_for_occurrence(
 'c1500000-0000-4000-8000-000000000007','c1500000-0000-4000-8000-000000000009')
 where id='c1500000-0000-4000-8000-000000000003'),1,
 'the assigned cook is not blocked by the target occurrence or its parent');
reset role;
insert into public.customer_bookings
 (id,customer_id,address_id,cook_id,cook_name,party_size,schedule_type,subscription_start_date,
  weekdays,start_time,end_time,assignment_mode)
values ('c1500000-0000-4000-8000-000000000012','c1500000-0000-4000-8000-000000000001',
 'c1500000-0000-4000-8000-000000000006','c1500000-0000-4000-8000-000000000003',
 'Task 15 A',2,'recurring',(select visit_day from task15_dates),
 array[1,2,3,4,5,6,7]::smallint[],'09:00','10:00','choose');
insert into public.booking_occurrences (id,booking_id,service_date,start_time,end_time,status,assigned_cook_id)
values ('c1500000-0000-4000-8000-000000000013','c1500000-0000-4000-8000-000000000012',
 (select visit_day from task15_dates),'08:00','08:45','scheduled','c1500000-0000-4000-8000-000000000003');
select ok(public.run_recurring_revalidation() > 0,'the scheduler processes both models');
select is((select status from public.occurrence_revalidation_results
 where occurrence_id='c1500000-0000-4000-8000-000000000009'),'eligible',
 'revalidation ignores a redundant parent and checks individual visit intervals');
select is((select status from public.occurrence_revalidation_results
 where occurrence_id='c1500000-0000-4000-8000-000000000010'),'exception',
 'an unassigned occurrence is reported');
select is((select count(*)::int from public.recurring_occurrence_revalidations
 where booking_id='c1500000-0000-4000-8000-000000000007'),0,
 'the legacy scheduler does not create booking/date checks for an occurrence-backed booking');
select is((select assigned_cook_id from public.booking_occurrences
 where id='c1500000-0000-4000-8000-000000000009'),
 'c1500000-0000-4000-8000-000000000003'::uuid,'revalidation does not change assignments');
insert into public.cook_leave_requests (cook_id,leave_date,start_time,end_time,full_day,reason,status,reviewed_at,reviewed_by)
values ('c1500000-0000-4000-8000-000000000004',(select visit_day from task15_dates),
 '00:00','24:00',true,'Test leave','approved',now(),'c1500000-0000-4000-8000-000000000002');
set local role service_role;
select throws_ok($$ select public.reassign_assigned_booking_occurrence(
 'c1500000-0000-4000-8000-000000000007','c1500000-0000-4000-8000-000000000009',
 (select visit_day from task15_dates),'c1500000-0000-4000-8000-000000000003',
 'c1500000-0000-4000-8000-000000000004','c1500000-0000-4000-8000-000000000002','Coverage') $$,
 'P0001','The selected cook is not eligible or available','approved leave blocks reassignment');
reset role;
delete from public.cook_leave_requests where cook_id='c1500000-0000-4000-8000-000000000004';
set local role service_role;
select lives_ok($$ select public.reassign_assigned_booking_occurrence(
 'c1500000-0000-4000-8000-000000000007','c1500000-0000-4000-8000-000000000009',
 (select visit_day from task15_dates),'c1500000-0000-4000-8000-000000000003',
 'c1500000-0000-4000-8000-000000000004','c1500000-0000-4000-8000-000000000002','Coverage') $$,
 'the exact occurrence can be reassigned');
select throws_ok($$ select public.reassign_assigned_booking_occurrence(
 'c1500000-0000-4000-8000-000000000007','c1500000-0000-4000-8000-000000000009',
 (select visit_day from task15_dates),'c1500000-0000-4000-8000-000000000003',
 'c1500000-0000-4000-8000-000000000004','c1500000-0000-4000-8000-000000000002','Coverage') $$,
 'P0001','The occurrence assignment changed; refresh and try again','a stale reassignment is rejected');
select lives_ok($$ select public.reassign_booking_occurrence(
 'c1500000-0000-4000-8000-000000000008',(select legacy_day from task15_dates),
 'c1500000-0000-4000-8000-000000000004','c1500000-0000-4000-8000-000000000002','Legacy coverage') $$,
 'legacy reassignment remains available without occurrences');
reset role;
select is((select count(*)::int from public.booking_occurrence_assignment_events
 where occurrence_id='c1500000-0000-4000-8000-000000000009'
 and actor_id='c1500000-0000-4000-8000-000000000002' and reason='Coverage'),1,
 'the reassignment records the verified admin and reason');
select ok(public.run_recurring_revalidation() > 0,'changed assignment is rechecked');
select is((select checked_cook_id from public.occurrence_revalidation_results
 where occurrence_id='c1500000-0000-4000-8000-000000000009'),
 'c1500000-0000-4000-8000-000000000004'::uuid,'revalidation observes the replacement');
select * from finish();
rollback;
