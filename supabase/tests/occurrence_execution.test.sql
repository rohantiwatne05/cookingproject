begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

insert into auth.users (id, email, raw_user_meta_data) values
 ('b1000000-0000-4000-8000-000000000001', 'execution-customer@example.test', '{"account_type":"customer","full_name":"Test Customer"}'),
 ('b1000000-0000-4000-8000-000000000002', 'execution-other@example.test', '{"account_type":"customer","full_name":"Other Customer"}'),
 ('b1000000-0000-4000-8000-000000000003', 'execution-cook@example.test', '{}'),
 ('b1000000-0000-4000-8000-000000000004', 'execution-wrong-cook@example.test', '{}'),
 ('b1000000-0000-4000-8000-000000000005', 'execution-admin@example.test', '{}');
insert into public.cook_profiles
 (id, display_name, supported_cuisines, service_postal_codes, available_weekdays, available_from, available_to, is_active)
values
 ('b1000000-0000-4000-8000-000000000003','Test Cook',array['North Indian'],array['411001'],array[1,2,3,4,5,6,7]::smallint[],'00:00','23:59',true),
 ('b1000000-0000-4000-8000-000000000004','Other Cook',array['North Indian'],array['411001'],array[1,2,3,4,5,6,7]::smallint[],'00:00','23:59',true);
insert into public.customer_addresses (id, user_id, label, address_line_1, city, state, postal_code)
values ('b1000000-0000-4000-8000-000000000006','b1000000-0000-4000-8000-000000000001','Home','Test street','Pune','Maharashtra','411001');
insert into public.customer_bookings
 (id, customer_id, address_id, cook_id, cook_name, party_size, schedule_type, service_date, start_time, end_time, assignment_mode)
values ('b1000000-0000-4000-8000-000000000007','b1000000-0000-4000-8000-000000000001',
 'b1000000-0000-4000-8000-000000000006','b1000000-0000-4000-8000-000000000003','Test Cook',2,'one_time',
 (statement_timestamp() at time zone 'Asia/Kolkata')::date,'00:00','01:00','choose');
select set_config('request.jwt.claim.sub','b1000000-0000-4000-8000-000000000005',true);
select set_config('rasoigo.occurrence_event_reason','Test fixture',true);
insert into public.booking_occurrences (id, booking_id, service_date, start_time, end_time, status, assigned_cook_id) values
 ('b1000000-0000-4000-8000-000000000008','b1000000-0000-4000-8000-000000000007',(statement_timestamp() at time zone 'Asia/Kolkata')::date,'00:00','01:00','scheduled','b1000000-0000-4000-8000-000000000003'),
 ('b1000000-0000-4000-8000-000000000009','b1000000-0000-4000-8000-000000000007',(statement_timestamp() at time zone 'Asia/Kolkata')::date,'02:00','03:00','scheduled','b1000000-0000-4000-8000-000000000003'),
 ('b1000000-0000-4000-8000-000000000010','b1000000-0000-4000-8000-000000000007',(statement_timestamp() at time zone 'Asia/Kolkata')::date,'04:00','05:00','scheduled','b1000000-0000-4000-8000-000000000003');

select ok(not has_function_privilege('authenticated','public.admin_transition_occurrence_visit(uuid,text,uuid,text)','execute'),'authenticated users cannot call admin operation');
select ok(not has_function_privilege('authenticated','public.transition_occurrence_visit_internal(uuid,text,uuid,boolean,text)','execute'),'internal transition is private');
select set_config('request.jwt.claim.sub','b1000000-0000-4000-8000-000000000004',true);
set local role authenticated;
select is((select count(*)::integer from public.list_portal_occurrence_visits()),0,'unassigned cook cannot see occurrences');
select is((select count(*)::integer from public.cook_occurrence_backed_bookings()),0,'unrelated cook cannot enumerate occurrence-backed bookings');
select throws_ok($$ select public.transition_occurrence_visit('b1000000-0000-4000-8000-000000000008','arrive') $$,
 'P0001','Occurrence not found or unavailable','wrong cook cannot arrive');
reset role;
select set_config('request.jwt.claim.sub','b1000000-0000-4000-8000-000000000005',true);
select set_config('rasoigo.occurrence_event_reason','Second cook fixture',true);
insert into public.booking_occurrences (id,booking_id,service_date,start_time,end_time,status,assigned_cook_id)
values ('b1000000-0000-4000-8000-000000000013','b1000000-0000-4000-8000-000000000007',
 (statement_timestamp() at time zone 'Asia/Kolkata')::date,'06:00','07:00','scheduled','b1000000-0000-4000-8000-000000000004');
select set_config('request.jwt.claim.sub','b1000000-0000-4000-8000-000000000004',true);
set local role authenticated;
select is((select count(*)::integer from public.list_portal_occurrence_visits()),1,'second cook sees only their own occurrence in the same booking');
select is((select count(*)::integer from public.list_assigned_cook_occurrences()),1,'schedule RPC excludes other cooks occurrences');
select set_config('request.jwt.claim.sub','b1000000-0000-4000-8000-000000000003',true);
select is((select count(*)::integer from public.list_portal_occurrence_visits()),3,'assigned cook sees all three individual visits');
select is((select count(*)::integer from public.cook_occurrence_backed_bookings()),1,'parent cook can suppress a booking that has occurrences');
select public.accept_occurrence_assignment('b1000000-0000-4000-8000-000000000008','1.0');
select public.accept_occurrence_assignment('b1000000-0000-4000-8000-000000000010','1.0');
select is(public.transition_occurrence_visit('b1000000-0000-4000-8000-000000000008','arrive'),'arrived','assigned cook arrives');
select is(public.transition_occurrence_visit('b1000000-0000-4000-8000-000000000008','arrive'),'arrived','arrival retry is idempotent');
select throws_ok($$ select public.transition_occurrence_visit('b1000000-0000-4000-8000-000000000008','verify') $$,
 'P0001','Occurrence not found or unavailable','cook cannot verify own visit');
select throws_ok($$ select public.transition_occurrence_visit('b1000000-0000-4000-8000-000000000008','start') $$,
 'P0001','Invalid visit transition','unverified service cannot start');
select set_config('request.jwt.claim.sub','b1000000-0000-4000-8000-000000000002',true);
select is((select count(*)::integer from public.list_portal_occurrence_visits()),0,'unrelated customer cannot see visits');
select throws_ok($$ select public.transition_occurrence_visit('b1000000-0000-4000-8000-000000000008','verify') $$,
 'P0001','Occurrence not found or unavailable','wrong customer cannot verify');
select throws_ok($$ select public.transition_occurrence_visit('b1000000-0000-4000-8000-000000000009','cancel','bad') $$,
 'P0001','Occurrence not found or unavailable','unrelated customer cannot cancel');
select set_config('request.jwt.claim.sub','b1000000-0000-4000-8000-000000000001',true);
select is((select count(*)::integer from public.list_portal_occurrence_visits()),4,'owner sees same-day individual visits');
select is((select execution_status from public.list_portal_occurrence_visits() where occurrence_id='b1000000-0000-4000-8000-000000000008'),'arrived','owner sees arrival status for the correct occurrence');
select is(public.transition_occurrence_visit('b1000000-0000-4000-8000-000000000008','verify'),'verified','customer verifies the exact occurrence');
select is(public.transition_occurrence_visit('b1000000-0000-4000-8000-000000000008','verify'),'verified','verification retry is idempotent');
select throws_ok($$ select public.transition_occurrence_visit('b1000000-0000-4000-8000-000000000009','verify') $$,
 'P0001','Visit has not been started','verification cannot be reused for another occurrence');
select set_config('request.jwt.claim.sub','b1000000-0000-4000-8000-000000000003',true);
select is(public.transition_occurrence_visit('b1000000-0000-4000-8000-000000000008','start'),'in_progress','verified visit starts');
select is(public.transition_occurrence_visit('b1000000-0000-4000-8000-000000000008','complete'),'completed','visit completes');
select is(public.transition_occurrence_visit('b1000000-0000-4000-8000-000000000008','complete'),'completed','completion retry is idempotent');
reset role;
select is((select count(*)::integer from public.booking_visits where occurrence_id='b1000000-0000-4000-8000-000000000008'),1,'one execution per occurrence');
select ok((select arrived_at <= verified_at and verified_at <= started_at and started_at <= completed_at
 from public.booking_visits where occurrence_id='b1000000-0000-4000-8000-000000000008'),'timestamps are ordered');
select is((select status from public.booking_occurrences where id='b1000000-0000-4000-8000-000000000008'),'completed','parent occurrence completes atomically');
select is((select status from public.booking_occurrences where id='b1000000-0000-4000-8000-000000000009'),'scheduled','same-day sibling remains independent');
select is((select count(*)::integer from public.booking_occurrence_execution_events where occurrence_id='b1000000-0000-4000-8000-000000000008'),4,'every real transition is audited once');
select throws_ok($$ update public.booking_occurrence_execution_events set reason='altered'
 where occurrence_id='b1000000-0000-4000-8000-000000000008' $$,'P0001','Occurrence assignment events are immutable','execution audit is immutable');
select throws_ok($$ update public.booking_visits set started_at=verified_at - interval '1 minute'
 where occurrence_id='b1000000-0000-4000-8000-000000000008' $$,'23514',null,'invalid timestamp ordering is rejected');

select set_config('request.jwt.claim.sub','b1000000-0000-4000-8000-000000000001',true);
set local role authenticated;
select is(public.transition_occurrence_visit('b1000000-0000-4000-8000-000000000009','cancel','Customer request'),'cancelled','customer cancels one occurrence');
select is(public.transition_occurrence_visit('b1000000-0000-4000-8000-000000000009','cancel','Customer request'),'cancelled','cancellation retry is idempotent');
select set_config('request.jwt.claim.sub','b1000000-0000-4000-8000-000000000003',true);
select is(public.transition_occurrence_visit('b1000000-0000-4000-8000-000000000010','arrive'),'arrived','another visit arrives');
savepoint execution_rollback;
select is(public.transition_occurrence_visit('b1000000-0000-4000-8000-000000000010','raise_exception','Needs help'),'exception','cook raises exception');
rollback to savepoint execution_rollback;
reset role;
select is((select count(*)::integer from public.booking_occurrence_execution_events where occurrence_id='b1000000-0000-4000-8000-000000000010'),1,'rollback removes exception and audit together');
set local role authenticated;
select is(public.transition_occurrence_visit('b1000000-0000-4000-8000-000000000010','raise_exception','Needs help'),'exception','exception can be raised');
reset role;
set local role service_role;
select is(public.admin_transition_occurrence_visit('b1000000-0000-4000-8000-000000000010','resolve','b1000000-0000-4000-8000-000000000005','Resolved'),'arrived','admin resumes previous state');
select is(public.admin_transition_occurrence_visit('b1000000-0000-4000-8000-000000000010','resolve','b1000000-0000-4000-8000-000000000005','Resolved'),'arrived','resolution retry is idempotent');
select is(public.admin_transition_occurrence_visit('b1000000-0000-4000-8000-000000000010','raise_exception','b1000000-0000-4000-8000-000000000005','Cannot continue'),'exception','admin can reopen an exception');
select is(public.admin_transition_occurrence_visit('b1000000-0000-4000-8000-000000000010','resolve_cancel','b1000000-0000-4000-8000-000000000005','Cancel safely'),'cancelled','admin can resolve by cancellation');
select is(public.admin_transition_occurrence_visit('b1000000-0000-4000-8000-000000000010','resolve_cancel','b1000000-0000-4000-8000-000000000005','Cancel safely'),'cancelled','admin cancellation retry is idempotent');
reset role;
select is((select status from public.booking_occurrences where id='b1000000-0000-4000-8000-000000000010'),'cancelled','admin cancellation updates the occurrence');
select ok((select arrived_at is not null from public.booking_visits where occurrence_id='b1000000-0000-4000-8000-000000000010'),'admin cancellation preserves arrival history');
select throws_ok($$ insert into public.booking_visits (booking_id, service_date)
 values ('b1000000-0000-4000-8000-000000000007',(statement_timestamp() at time zone 'Asia/Kolkata')::date) $$,
 'P0001','An individual visit exists for this booking and date; contact support','legacy creation is blocked for occurrence dates');

insert into public.customer_bookings
 (id, customer_id, address_id, cook_id, cook_name, party_size, schedule_type, subscription_start_date, weekdays, start_time, end_time, assignment_mode)
values ('b1000000-0000-4000-8000-000000000011','b1000000-0000-4000-8000-000000000001',
 'b1000000-0000-4000-8000-000000000006','b1000000-0000-4000-8000-000000000003','Test Cook',2,'recurring',
 (statement_timestamp() at time zone 'Asia/Kolkata')::date - 1,array[1,2,3,4,5,6,7]::smallint[],'06:00','07:00','choose');
insert into public.booking_visits (booking_id,service_date)
values ('b1000000-0000-4000-8000-000000000011',(statement_timestamp() at time zone 'Asia/Kolkata')::date);
select set_config('request.jwt.claim.sub','b1000000-0000-4000-8000-000000000005',true);
select set_config('rasoigo.occurrence_event_reason','Fixture',true);
insert into public.booking_occurrences (id,booking_id,service_date,start_time,end_time,status,assigned_cook_id)
values ('b1000000-0000-4000-8000-000000000012','b1000000-0000-4000-8000-000000000011',
 (statement_timestamp() at time zone 'Asia/Kolkata')::date,'06:00','07:00','scheduled','b1000000-0000-4000-8000-000000000003');
select set_config('request.jwt.claim.sub','b1000000-0000-4000-8000-000000000003',true);
set local role authenticated;
select public.accept_occurrence_assignment('b1000000-0000-4000-8000-000000000012','1.0');
select throws_ok($$ select public.transition_occurrence_visit('b1000000-0000-4000-8000-000000000012','arrive') $$,
 'P0001','A legacy visit exists for this booking and date; contact support','legacy history blocks duplicate occurrence execution');
reset role;

select * from finish();
rollback;
