begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();
insert into auth.users (id,email,raw_user_meta_data) values
 ('b3000000-0000-4000-8000-000000000001','revalidate-customer@example.test','{"account_type":"customer","full_name":"Customer"}'),
 ('b3000000-0000-4000-8000-000000000002','revalidate-admin@example.test','{}'),
 ('b3000000-0000-4000-8000-000000000003','revalidate-cook@example.test','{}'),
 ('b3000000-0000-4000-8000-000000000009','revalidate-replacement@example.test','{}');
insert into public.service_areas (id,name,city,state,postal_codes,is_active)
values ('b3000000-0000-4000-8000-000000000004','Revalidation Area','Pune','Maharashtra',array['454537'],true);
insert into public.customer_addresses (id,user_id,label,address_line_1,city,state,postal_code,service_area_id) values
 ('b3000000-0000-4000-8000-000000000005','b3000000-0000-4000-8000-000000000001','Home','1 Test Street','Pune','Maharashtra','454537','b3000000-0000-4000-8000-000000000004'),
 ('b3000000-0000-4000-8000-000000000006','b3000000-0000-4000-8000-000000000001','Work','2 Test Street','Pune','Maharashtra','454537','b3000000-0000-4000-8000-000000000004');
insert into public.cook_profiles (id,display_name,supported_cuisines,can_cook_non_veg,service_postal_codes,available_weekdays,available_from,available_to,evening_available_from,evening_available_to,is_active,primary_service_area_id)
values
 ('b3000000-0000-4000-8000-000000000003','Cook',array['North Indian'],true,array['454537'],array[1,2,3,4,5,6,7]::smallint[],'08:00','14:00','16:00','18:00',true,'b3000000-0000-4000-8000-000000000004'),
 ('b3000000-0000-4000-8000-000000000009','Replacement',array['North Indian'],true,array['454537'],array[1,2,3,4,5,6,7]::smallint[],'08:00','14:00','16:00','18:00',true,'b3000000-0000-4000-8000-000000000004');
insert into public.cook_profiles (display_name,supported_cuisines,can_cook_non_veg,service_postal_codes,available_weekdays,available_from,available_to,is_active)
select 'Revalidation Helper ' || n,array['North Indian'],true,array['454537'],array[1,2,3,4,5,6,7]::smallint[],'08:00','20:00',true from generate_series(1,10) n;
insert into public.cook_service_areas (cook_id,service_area_id)
values ('b3000000-0000-4000-8000-000000000003','b3000000-0000-4000-8000-000000000004'),
 ('b3000000-0000-4000-8000-000000000009','b3000000-0000-4000-8000-000000000004');
insert into public.cook_documents (cook_id,kind,object_path,status)
select 'b3000000-0000-4000-8000-000000000003',kind,'b3000000-0000-4000-8000-000000000003/'||kind,'approved'
from unnest(array['identity','address','police','photo']) as kind;
insert into public.cook_documents (cook_id,kind,object_path,status)
select 'b3000000-0000-4000-8000-000000000009',kind,'b3000000-0000-4000-8000-000000000009/'||kind,'approved'
from unnest(array['identity','address','police','photo']) as kind;
create temporary table revalidation_day as select (now() at time zone 'Asia/Kolkata')::date + 1 as day;
insert into public.customer_bookings (id,customer_id,address_id,cook_id,cook_name,party_size,schedule_type,subscription_start_date,weekdays,start_time,end_time,assignment_mode)
values ('b3000000-0000-4000-8000-000000000007','b3000000-0000-4000-8000-000000000001','b3000000-0000-4000-8000-000000000005','b3000000-0000-4000-8000-000000000003','Cook',2,'recurring',(select day from revalidation_day),array[1,2,3,4,5,6,7]::smallint[],'10:30','11:30','auto');

select ok(not has_function_privilege('authenticated','public.run_recurring_revalidation()','execute'),'ordinary users cannot run the job');
select ok((select active from cron.job where jobname='rasoigo-recurring-revalidation'),'the recurring job is scheduled');
select ok(public.run_recurring_revalidation() > 0,'the job validates occurrences');
select is((select status from public.recurring_occurrence_revalidations where booking_id='b3000000-0000-4000-8000-000000000007' and service_date=(select day from revalidation_day)),'eligible','an eligible occurrence passes');
select ok((select checked_within_48_hours from public.recurring_occurrence_revalidations where booking_id='b3000000-0000-4000-8000-000000000007' and service_date=(select day from revalidation_day)),'the upcoming occurrence is rechecked within 48 hours');
select is((select count(*)::int from public.recurring_occurrence_revalidations where booking_id='b3000000-0000-4000-8000-000000000007' and ((service_date + time '10:30') at time zone 'Asia/Kolkata') > statement_timestamp() + interval '28 days'),0,'dates beyond the rolling 28-day horizon are not processed');
update public.recurring_occurrence_revalidations set checked_within_48_hours=false where booking_id='b3000000-0000-4000-8000-000000000007' and service_date=(select day from revalidation_day);
select is(public.run_recurring_revalidation(),1,'crossing into the 48-hour window triggers another check');
select ok((select checked_within_48_hours from public.recurring_occurrence_revalidations where booking_id='b3000000-0000-4000-8000-000000000007' and service_date=(select day from revalidation_day)),'the 48-hour check is recorded');
select is(public.run_recurring_revalidation(),0,'duplicate execution does no duplicate work');
update public.cook_documents set expires_on=(select day from revalidation_day) where cook_id='b3000000-0000-4000-8000-000000000003' and kind='police';
update public.recurring_occurrence_revalidations set checked_at=now()-interval '2 days';
select ok(public.run_recurring_revalidation() > 0,'daily validation catches eligibility changes');
select is((select status from public.recurring_occurrence_exceptions where booking_id='b3000000-0000-4000-8000-000000000007' and service_date=(select day+1 from revalidation_day)),'open','document expiry opens an exception');
select is(public.run_recurring_revalidation(),0,'a repeated job does not duplicate exceptions');
select is((select count(*)::int from public.recurring_occurrence_exception_audit where booking_id='b3000000-0000-4000-8000-000000000007' and service_date=(select day+1 from revalidation_day)),1,'one exception opening is audited');
update public.cook_documents set expires_on=null where cook_id='b3000000-0000-4000-8000-000000000003' and kind='police';
insert into public.cook_leave_requests (cook_id,leave_date,start_time,end_time,full_day,reason,status,reviewed_at,reviewed_by)
values ('b3000000-0000-4000-8000-000000000003',(select day+1 from revalidation_day),'00:00','24:00',true,'Leave','approved',now(),'b3000000-0000-4000-8000-000000000002');
select public.update_locality_travel_time('b3000000-0000-4000-8000-000000000004','b3000000-0000-4000-8000-000000000004',20,'b3000000-0000-4000-8000-000000000002');
select ok(public.run_recurring_revalidation() > 0,'route changes trigger revalidation');
select ok((select reason like '%leave%' from public.recurring_occurrence_exceptions where booking_id='b3000000-0000-4000-8000-000000000007' and service_date=(select day+1 from revalidation_day)),'approved leave is reported');
delete from public.cook_leave_requests where cook_id='b3000000-0000-4000-8000-000000000003';
select public.update_locality_travel_time('b3000000-0000-4000-8000-000000000004','b3000000-0000-4000-8000-000000000004',21,'b3000000-0000-4000-8000-000000000002');
select public.run_recurring_revalidation();
select is((select status from public.recurring_occurrence_exceptions where booking_id='b3000000-0000-4000-8000-000000000007' and service_date=(select day+1 from revalidation_day)),'resolved','a newly eligible occurrence is resolved');
insert into public.customer_bookings (id,customer_id,address_id,cook_id,cook_name,party_size,schedule_type,subscription_start_date,weekdays,start_time,end_time,assignment_mode)
values ('b3000000-0000-4000-8000-000000000008','b3000000-0000-4000-8000-000000000001','b3000000-0000-4000-8000-000000000006','b3000000-0000-4000-8000-000000000003','Cook',2,'recurring',(select day from revalidation_day),array[1,2,3,4,5,6,7]::smallint[],'09:00','10:00','auto');
select public.update_locality_travel_time('b3000000-0000-4000-8000-000000000004','b3000000-0000-4000-8000-000000000004',20,'b3000000-0000-4000-8000-000000000002');
select public.run_recurring_revalidation();
select is((select status from public.recurring_occurrence_revalidations where booking_id='b3000000-0000-4000-8000-000000000007' and service_date=(select day from revalidation_day)),'eligible','feasible recurring neighbours remain eligible');
select public.update_locality_travel_time('b3000000-0000-4000-8000-000000000004','b3000000-0000-4000-8000-000000000004',30,'b3000000-0000-4000-8000-000000000002');
select public.run_recurring_revalidation();
select is((select status from public.recurring_occurrence_exceptions where booking_id='b3000000-0000-4000-8000-000000000007' and service_date=(select day from revalidation_day)),'open','infeasible recurring travel opens an exception');
select lives_ok($$ select public.reassign_booking_occurrence('b3000000-0000-4000-8000-000000000007',(select day from revalidation_day),'b3000000-0000-4000-8000-000000000009','b3000000-0000-4000-8000-000000000002','Resolve travel conflict') $$,'an admin can reassign an affected occurrence');
select public.run_recurring_revalidation();
select is((select status from public.recurring_occurrence_exceptions where booking_id='b3000000-0000-4000-8000-000000000007' and service_date=(select day from revalidation_day)),'resolved','a successful reassignment resolves the exception after revalidation');
select is((select count(*)::int from public.booking_occurrence_assignment_audit where booking_id='b3000000-0000-4000-8000-000000000007' and actor_id='b3000000-0000-4000-8000-000000000002'),1,'admin reassignment is audited');
select is((select status from public.customer_bookings where id='b3000000-0000-4000-8000-000000000007'),'confirmed','confirmed bookings remain unchanged');
select * from finish();
rollback;
