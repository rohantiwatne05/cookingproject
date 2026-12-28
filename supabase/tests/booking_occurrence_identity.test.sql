begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

insert into auth.users (id, email, raw_user_meta_data) values
 ('a6000000-0000-4000-8000-000000000001','occurrence-identity-customer@example.test','{"account_type":"customer","full_name":"Occurrence Customer"}'),
 ('a6000000-0000-4000-8000-000000000002','occurrence-identity-admin@example.test','{}'),
 ('a6000000-0000-4000-8000-000000000005','occurrence-identity-cook@example.test','{}');
insert into public.service_areas (id, name, city, state, postal_codes, is_active)
values ('a6000000-0000-4000-8000-000000000003','Identity Area','Pune','Maharashtra',array['454537'],true);
insert into public.customer_addresses (id,user_id,label,address_line_1,city,state,postal_code,service_area_id)
values ('a6000000-0000-4000-8000-000000000004','a6000000-0000-4000-8000-000000000001','Home','1 Test Street','Pune','Maharashtra','454537','a6000000-0000-4000-8000-000000000003');
insert into public.cook_profiles (id,display_name,supported_cuisines,service_postal_codes,available_weekdays,available_from,available_to,is_active)
values
 ('a6000000-0000-4000-8000-000000000005','First Cook',array['North Indian'],array['454537'],array[1,2,3,4,5,6,7]::smallint[],'08:00','20:00',true),
 ('a6000000-0000-4000-8000-000000000006','Second Cook',array['North Indian'],array['454537'],array[1,2,3,4,5,6,7]::smallint[],'08:00','20:00',true);
insert into public.customer_bookings
 (id,customer_id,address_id,cook_id,cook_name,party_size,schedule_type,subscription_start_date,weekdays,start_time,end_time,assignment_mode)
values
 ('a6000000-0000-4000-8000-000000000007','a6000000-0000-4000-8000-000000000001','a6000000-0000-4000-8000-000000000004','a6000000-0000-4000-8000-000000000005','First Cook',2,'recurring','2030-01-01',array[1,2,3,4,5,6,7]::smallint[],'09:00','10:00','choose'),
 ('a6000000-0000-4000-8000-000000000008','a6000000-0000-4000-8000-000000000001','a6000000-0000-4000-8000-000000000004','a6000000-0000-4000-8000-000000000006','Second Cook',2,'recurring','2030-01-01',array[1,2,3,4,5,6,7]::smallint[],'09:00','10:00','choose');
insert into public.booking_visits (booking_id, service_date)
values ('a6000000-0000-4000-8000-000000000007','2030-01-01');

select set_config('request.jwt.claim.sub','a6000000-0000-4000-8000-000000000002',true);
select set_config('rasoigo.occurrence_event_reason','Fixture assignment',true);
insert into public.booking_occurrences
 (id,booking_id,service_date,start_time,end_time,assigned_cook_id)
values
 ('a6000000-0000-4000-8000-000000000009','a6000000-0000-4000-8000-000000000007','2030-01-01','09:00','10:00','a6000000-0000-4000-8000-000000000005'),
 ('a6000000-0000-4000-8000-000000000010','a6000000-0000-4000-8000-000000000007','2030-01-01','10:30','12:00','a6000000-0000-4000-8000-000000000006');
select is((select count(distinct id)::integer from public.booking_occurrences
 where booking_id = 'a6000000-0000-4000-8000-000000000007' and service_date = '2030-01-01'),
 2, 'two visits on one day have distinct identities');
select is((select duration_minutes from public.booking_occurrences where id = 'a6000000-0000-4000-8000-000000000010'),
 90, 'duration is stored independently');
select is((select assigned_cook_id from public.booking_occurrences where id = 'a6000000-0000-4000-8000-000000000009'),
 'a6000000-0000-4000-8000-000000000005'::uuid, 'first occurrence has its own cook');
select is((select assigned_cook_id from public.booking_occurrences where id = 'a6000000-0000-4000-8000-000000000010'),
 'a6000000-0000-4000-8000-000000000006'::uuid, 'second occurrence has its own cook');
select is((select count(*)::integer from public.booking_occurrence_assignment_events
 where actor_id = 'a6000000-0000-4000-8000-000000000002' and reason = 'Fixture assignment'),
 2, 'initial assignments are recorded automatically with the actor');
update public.booking_occurrences set assigned_cook_id = 'a6000000-0000-4000-8000-000000000005'
where id = 'a6000000-0000-4000-8000-000000000010';
select is((select assigned_cook_id from public.booking_occurrences where id = 'a6000000-0000-4000-8000-000000000009'),
 'a6000000-0000-4000-8000-000000000005'::uuid, 'updating one occurrence leaves the other unchanged');
select is((select count(*)::integer from public.booking_occurrence_assignment_events
 where occurrence_id = 'a6000000-0000-4000-8000-000000000010'
 and previous_cook_id = 'a6000000-0000-4000-8000-000000000006'
 and assigned_cook_id = 'a6000000-0000-4000-8000-000000000005'),
 1, 'a successful assignment change records both cooks');
update public.booking_occurrences set status = 'scheduled'
where id = 'a6000000-0000-4000-8000-000000000010';
select is((select count(*)::integer from public.booking_occurrence_assignment_events
 where occurrence_id = 'a6000000-0000-4000-8000-000000000010'
 and previous_status = 'planned' and new_status = 'scheduled'),
 1, 'status changes are recorded automatically');
select throws_ok($$ do $body$ begin
 update public.booking_occurrences set status = 'completed'
 where id = 'a6000000-0000-4000-8000-000000000010';
 raise exception 'Roll back transition';
end $body$ $$, 'P0001', 'Roll back transition', 'a failed transaction rolls back the status transition');
select is((select count(*)::integer from public.booking_occurrence_assignment_events
 where occurrence_id = 'a6000000-0000-4000-8000-000000000010' and new_status = 'completed'),
 0, 'a rolled-back transition leaves no event');
select set_config('rasoigo.occurrence_event_reason','',true);
select throws_ok($$ update public.booking_occurrences set status = 'completed'
 where id = 'a6000000-0000-4000-8000-000000000010' $$,
 'P0001', 'An actor and reason are required for an occurrence transition', 'transitions require an audit reason');
select set_config('rasoigo.occurrence_event_reason','Fixture assignment',true);
select throws_ok($$ insert into public.booking_occurrences (booking_id,service_date,start_time,end_time,assigned_cook_id)
 values ('a6000000-0000-4000-8000-000000000007','2030-01-01','09:30','10:30','a6000000-0000-4000-8000-000000000006') $$,
 '23P01', null, 'overlapping visits for a booking are rejected even with different cooks');
select throws_ok($$ insert into public.booking_occurrences (booking_id,service_date,start_time,end_time,assigned_cook_id)
 values ('a6000000-0000-4000-8000-000000000008','2030-01-01','09:30','10:30','a6000000-0000-4000-8000-000000000005') $$,
 '23P01', null, 'a cook cannot overlap across occurrence records');
select lives_ok($$ insert into public.booking_occurrences (booking_id,service_date,start_time,end_time)
 values ('a6000000-0000-4000-8000-000000000007','2030-01-01','12:00','13:00') $$,
 'adjacent visits are allowed');
select throws_ok($$ update public.booking_occurrences set id = gen_random_uuid()
 where id = 'a6000000-0000-4000-8000-000000000009' $$,
 'P0001', 'Occurrence identity and booking cannot be changed', 'occurrence identity is immutable');
select throws_ok($$ update public.booking_occurrences set booking_id = 'a6000000-0000-4000-8000-000000000008'
 where id = 'a6000000-0000-4000-8000-000000000009' $$,
 'P0001', 'Occurrence identity and booking cannot be changed', 'occurrences cannot move to another booking');
select ok(not has_table_privilege('authenticated','public.booking_occurrences','insert'), 'customers cannot create unintegrated occurrences');
select ok(not has_table_privilege('service_role','public.booking_occurrences','insert'), 'application service role cannot create unintegrated occurrences');
select ok(not has_table_privilege('service_role','public.booking_occurrences','update'), 'application service role cannot assign unintegrated occurrences');
select ok(not has_table_privilege('service_role','public.booking_occurrence_assignment_events','insert'), 'application service role cannot invent assignment events');
select is((select count(*)::integer from public.booking_visits where booking_id = 'a6000000-0000-4000-8000-000000000007'),
 1, 'legacy visit record is unchanged');
select is((select cook_id from public.customer_bookings where id = 'a6000000-0000-4000-8000-000000000007'),
 'a6000000-0000-4000-8000-000000000005'::uuid, 'legacy series assignment is unchanged');

insert into public.booking_occurrence_assignment_events
 (occurrence_id,previous_cook_id,assigned_cook_id,actor_id,reason)
values ('a6000000-0000-4000-8000-000000000010','a6000000-0000-4000-8000-000000000006',
 'a6000000-0000-4000-8000-000000000005','a6000000-0000-4000-8000-000000000002','Test event');
select throws_ok($$ update public.booking_occurrence_assignment_events set reason = 'Rewritten' $$,
 'P0001', 'Occurrence assignment events are immutable', 'assignment events cannot be rewritten');
select throws_ok($$ delete from public.booking_occurrence_assignment_events $$,
 'P0001', 'Occurrence assignment events are immutable', 'assignment events cannot be deleted');

update public.booking_occurrences set status = 'scheduled'
where id = 'a6000000-0000-4000-8000-000000000009';
select ok(not has_function_privilege('anon','public.list_assigned_cook_occurrences()','execute'),
 'anonymous callers cannot read assigned occurrence schedules');
select set_config('request.jwt.claim.sub','a6000000-0000-4000-8000-000000000005',true);
set local role authenticated;
select is((select count(*)::integer from public.list_assigned_cook_occurrences()), 2,
 'assigned cook sees both same-day scheduled occurrences');
select is((select count(distinct occurrence_id)::integer from public.list_assigned_cook_occurrences()), 2,
 'each displayed reservation has its own occurrence identity');
select is((select address->>'address_line_1' from public.list_assigned_cook_occurrences()
 where occurrence_id = 'a6000000-0000-4000-8000-000000000010'), '1 Test Street',
 'the assigned cook sees the visit address');
reset role;
select set_config('request.jwt.claim.sub','a6000000-0000-4000-8000-000000000006',true);
set local role authenticated;
select is((select count(*)::integer from public.list_assigned_cook_occurrences()), 0,
 'another cook cannot read these occurrences');
reset role;
select set_config('request.jwt.claim.sub','a6000000-0000-4000-8000-000000000001',true);
set local role authenticated;
select is((select count(*)::integer from public.list_assigned_cook_occurrences()), 0,
 'a customer cannot read a cook occurrence schedule');
reset role;
select set_config('request.jwt.claim.sub','a6000000-0000-4000-8000-000000000002',true);

insert into public.booking_occurrences (id,booking_id,service_date,start_time,end_time,status,assigned_cook_id)
values ('a6000000-0000-4000-8000-000000000011','a6000000-0000-4000-8000-000000000007',
 (now() at time zone 'Asia/Kolkata')::date - 1,'09:00','10:00','completed','a6000000-0000-4000-8000-000000000006');
insert into public.booking_occurrences (id,booking_id,service_date,start_time,end_time,assigned_cook_id)
values ('a6000000-0000-4000-8000-000000000012','a6000000-0000-4000-8000-000000000007','2030-01-02','14:00','15:00','a6000000-0000-4000-8000-000000000005');
insert into public.booking_visits (occurrence_id,service_date,execution_status,execution_cook_id,
 arrived_at,arrived_by,verified_at,verified_by,started_at,started_by)
values ('a6000000-0000-4000-8000-000000000012','2030-01-02','in_progress',
 'a6000000-0000-4000-8000-000000000005',now(),'a6000000-0000-4000-8000-000000000005',
 now(),'a6000000-0000-4000-8000-000000000001',now(),'a6000000-0000-4000-8000-000000000005');

select throws_ok($$ update public.customer_bookings set start_time = '08:30'
 where id = 'a6000000-0000-4000-8000-000000000007' $$,
 'P0001','Contact support before changing a booking with individual visits',
 'parent schedule cannot overwrite individual occurrences');
select set_config('request.jwt.claim.sub','a6000000-0000-4000-8000-000000000002',true);
set local role authenticated;
select throws_ok($$ select public.cancel_customer_booking('a6000000-0000-4000-8000-000000000007') $$,
 'P0001','Booking not found','another user cannot cancel the booking');
select is((select count(*)::integer from public.customer_occurrence_summaries(
 array['a6000000-0000-4000-8000-000000000007']::uuid[])),0,'another user cannot read occurrence counts');
reset role;
select set_config('request.jwt.claim.sub','a6000000-0000-4000-8000-000000000001',true);
set local role authenticated;
select throws_ok($$ select public.cancel_customer_booking('a6000000-0000-4000-8000-000000000007') $$,
 'P0001','Contact support before cancelling a visit in progress','an in-progress visit blocks cancellation');
reset role;
select is((select status from public.customer_bookings where id = 'a6000000-0000-4000-8000-000000000007'),
 'confirmed','blocked cancellation leaves the parent confirmed');
select is((select count(*)::integer from public.booking_parent_change_events),0,'blocked cancellation has no parent audit');
update public.booking_visits set completed_at = now(), execution_status = 'completed',
 completed_by_cook_id = 'a6000000-0000-4000-8000-000000000005'
where occurrence_id = 'a6000000-0000-4000-8000-000000000012';
set local role authenticated;
select throws_ok($$ do $body$ begin
 perform public.cancel_customer_booking('a6000000-0000-4000-8000-000000000007');
 raise exception 'Rollback parent cancellation';
end $body$ $$,'P0001','Rollback parent cancellation','a later failure rolls back cancellation');
reset role;
select is((select count(*)::integer from public.booking_parent_change_events),0,'rollback leaves no parent audit');
select is((select count(*)::integer from public.booking_occurrence_assignment_events where new_status = 'cancelled'),
 0,'rollback leaves no cancellation events');
set local role authenticated;
select is(public.cancel_customer_booking('a6000000-0000-4000-8000-000000000007'),
 'a6000000-0000-4000-8000-000000000007'::uuid,'customer cancels the parent');
select is(public.cancel_customer_booking('a6000000-0000-4000-8000-000000000007'),
 'a6000000-0000-4000-8000-000000000007'::uuid,'repeated cancellation is idempotent');
reset role;
select is((select count(*)::integer from public.booking_occurrences where booking_id =
 'a6000000-0000-4000-8000-000000000007' and status = 'cancelled' and assigned_cook_id is null),
 3,'future unstarted occurrences are cancelled and release their cooks');
select is((select status from public.booking_occurrences where id = 'a6000000-0000-4000-8000-000000000011'),
 'completed','completed occurrence remains unchanged');
select is((select count(*)::integer from public.booking_visits where occurrence_id =
 'a6000000-0000-4000-8000-000000000012' and completed_at is not null),1,'verified visit history remains');
select is((select status from public.booking_occurrences where id = 'a6000000-0000-4000-8000-000000000012'),
 'planned','a verified occurrence is not silently cancelled');
select is((select count(*)::integer from public.booking_parent_change_events where booking_id =
 'a6000000-0000-4000-8000-000000000007' and actor_id = 'a6000000-0000-4000-8000-000000000001'
 and new_status = 'cancelled' and affected_occurrences = 3),1,'parent audit records the actor and affected count once');
select is((select count(*)::integer from public.booking_occurrence_assignment_events where new_status = 'cancelled'
 and actor_id = 'a6000000-0000-4000-8000-000000000001' and reason = 'Customer cancelled booking'),
 3,'each cancellation is audited with the authenticated customer');
select set_config('request.jwt.claim.sub','a6000000-0000-4000-8000-000000000005',true);
set local role authenticated;
select is((select count(*)::integer from public.list_assigned_cook_occurrences()), 0,
 'cancelled occurrences do not appear in the cook schedule');
reset role;
set local role service_role;
select throws_ok($$ select * from public.find_available_cooks_for_occurrence(
 'a6000000-0000-4000-8000-000000000007','a6000000-0000-4000-8000-000000000009') $$,
 'P0001','Occurrence not found or booking unavailable','cancelled occurrences cannot be matched');
reset role;

select * from finish();
rollback;
