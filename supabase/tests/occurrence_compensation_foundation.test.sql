begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

insert into auth.users (id,email,raw_user_meta_data) values
 ('d1700000-0000-4000-8000-000000000001','task17-customer@example.test','{"account_type":"customer","full_name":"Test"}'),
 ('d1700000-0000-4000-8000-000000000002','task17-cook@example.test','{}'),
 ('d1700000-0000-4000-8000-000000000003','task17-other@example.test','{}'),
 ('d1700000-0000-4000-8000-000000000004','task17-admin@example.test','{}');
insert into public.cook_profiles
 (id,display_name,supported_cuisines,service_postal_codes,available_weekdays,available_from,available_to,is_active)
values
 ('d1700000-0000-4000-8000-000000000002','Cook',array['North Indian'],array['411001'],array[1,2,3,4,5,6,7]::smallint[],'00:00','23:59',true),
 ('d1700000-0000-4000-8000-000000000003','Other',array['North Indian'],array['411001'],array[1,2,3,4,5,6,7]::smallint[],'00:00','23:59',true);
insert into public.customer_addresses (id,user_id,label,address_line_1,city,state,postal_code)
values ('d1700000-0000-4000-8000-000000000005','d1700000-0000-4000-8000-000000000001',
 'Home','Test street','Pune','Maharashtra','411001');
insert into public.customer_bookings
 (id,customer_id,address_id,cook_id,cook_name,party_size,schedule_type,
  subscription_start_date,weekdays,start_time,end_time,assignment_mode)
values ('d1700000-0000-4000-8000-000000000006','d1700000-0000-4000-8000-000000000001',
 'd1700000-0000-4000-8000-000000000005','d1700000-0000-4000-8000-000000000002','Cook',2,'recurring',
 (statement_timestamp() at time zone 'Asia/Kolkata')::date - 1,
 array[1,2,3,4,5,6,7]::smallint[],'00:00','01:00','choose');
select set_config('request.jwt.claim.sub','d1700000-0000-4000-8000-000000000004',true);
select set_config('rasoigo.occurrence_event_reason','Fixture',true);
insert into public.booking_occurrences (id,booking_id,service_date,start_time,end_time,status,assigned_cook_id)
select occurrence, 'd1700000-0000-4000-8000-000000000006',
 (statement_timestamp() at time zone 'Asia/Kolkata')::date, start_time::time, end_time::time,
 'scheduled', 'd1700000-0000-4000-8000-000000000002'
from (values
 ('d1700000-0000-4000-8000-000000000010'::uuid,'00:00','01:00'),
 ('d1700000-0000-4000-8000-000000000011'::uuid,'01:00','02:00'),
 ('d1700000-0000-4000-8000-000000000012'::uuid,'02:00','03:00'),
 ('d1700000-0000-4000-8000-000000000013'::uuid,'03:00','04:00'),
 ('d1700000-0000-4000-8000-000000000014'::uuid,'04:00','05:00')
) fixture(occurrence,start_time,end_time);

select is((select cook_basis_points from public.compensation_policy_versions where version='1.0'),7000,'approved cook percentage');
select is((select platform_basis_points from public.compensation_policy_versions where version='1.0'),3000,'approved platform percentage');
select throws_ok($$ update public.compensation_policy_versions set cook_basis_points=6000 where version='1.0' $$,
 'P0001','Occurrence assignment events are immutable','policy versions are immutable');
select throws_ok($$ insert into public.compensation_policy_versions values ('duplicate',
 (select effective_at from public.compensation_policy_versions where version='1.0'),7000,3000,'test',clock_timestamp()) $$,
 '23505',null,'policy effective starts cannot overlap');
select is((select cook_paise from public.calculate_partial_occurrence_compensation(100000,0,100000,7000)),70000::bigint,'70 percent on full collection');
select is((select platform_paise from public.calculate_partial_occurrence_compensation(100000,0,100000,7000)),30000::bigint,'30 percent on full collection');
select is((select subsidy_paise from public.calculate_partial_occurrence_compensation(100000,20000,40000,7000)),10000::bigint,'discount subsidy is proportional');
select is((select recognised_service_paise from public.calculate_partial_occurrence_compensation(100000,20000,40000,7000)),50000::bigint,'partial collected and subsidy value');
select is((select uncollected_paise from public.calculate_partial_occurrence_compensation(100000,20000,40000,7000)),40000::bigint,'uncollected balance remains separate');
select is((select cook_paise from public.calculate_partial_occurrence_compensation(100000,20000,40000,7000)),35000::bigint,'partial cook share');
select is((select cook_paise + platform_paise from public.calculate_partial_occurrence_compensation(1,0,1,7000)),1::bigint,'rounding preserves each paise');
select is(public.confirmed_arrival_cancellation_paise(100000,7000),35000::bigint,'confirmed arrival cancellation is half the normal share');
select is((select sum(public.allocate_package_visit_paise(349900,26,n))::bigint from generate_series(1,26) n),349900::bigint,'26 visits reconcile exactly');
select is((select sum(public.allocate_package_visit_paise(629900,52,n))::bigint from generate_series(1,52) n),629900::bigint,'52 visits reconcile exactly');
select throws_ok($$ select public.calculate_partial_occurrence_compensation(100,100,0,7000) $$,
 'P0001','Invalid financial inputs','fully subsidised visits need explicit financial review');
select throws_ok($$ select public.allocate_package_visit_paise(100,null,1) $$,
 'P0001','Invalid package allocation','invalid package size is rejected');

select set_config('request.jwt.claim.sub','d1700000-0000-4000-8000-000000000003',true);
set local role authenticated;
select throws_ok($$ select public.accept_occurrence_assignment('d1700000-0000-4000-8000-000000000010','1.0') $$,
 'P0001','Occurrence not found or unavailable','another cook cannot accept');
reset role;
select set_config('request.jwt.claim.sub','d1700000-0000-4000-8000-000000000002',true);
set local role authenticated;
select throws_ok($$ select public.transition_occurrence_visit('d1700000-0000-4000-8000-000000000010','arrive') $$,
 'P0001','Accept the assignment before marking arrival','arrival requires explicit acceptance');
select is(public.accept_occurrence_assignment('d1700000-0000-4000-8000-000000000010','1.0'),'1.0','assigned cook accepts occurrence');
select ok((select assignment_accepted from public.list_portal_occurrence_visits()
 where occurrence_id='d1700000-0000-4000-8000-000000000010'),'accepted status appears in cook portal');
reset role;
insert into public.compensation_policy_versions
 (version,effective_at,cook_basis_points,platform_basis_points,created_by)
values ('fixture-next',clock_timestamp(),7000,3000,'test');
set local role authenticated;
select is(public.accept_occurrence_assignment('d1700000-0000-4000-8000-000000000010','1.0'),'1.0','retry preserves original version');
select throws_ok($$ select public.accept_occurrence_assignment('d1700000-0000-4000-8000-000000000011','1.0') $$,
 'P0001','Compensation terms changed; refresh and review them','stale terms cannot be accepted');
select is(public.accept_occurrence_assignment('d1700000-0000-4000-8000-000000000011','fixture-next'),'fixture-next','new assignment uses current version');
select is(public.accept_occurrence_assignment('d1700000-0000-4000-8000-000000000012','fixture-next'),'fixture-next','third assignment accepted');
select is(public.accept_occurrence_assignment('d1700000-0000-4000-8000-000000000014','fixture-next'),'fixture-next','original cook accepts assignment');
reset role;
select set_config('request.jwt.claim.sub','d1700000-0000-4000-8000-000000000004',true);
select set_config('rasoigo.occurrence_event_reason','Replacement fixture',true);
update public.booking_occurrences set assigned_cook_id='d1700000-0000-4000-8000-000000000003'
where id='d1700000-0000-4000-8000-000000000014';
select set_config('request.jwt.claim.sub','d1700000-0000-4000-8000-000000000003',true);
set local role authenticated;
select is(public.accept_occurrence_assignment('d1700000-0000-4000-8000-000000000014','fixture-next'),'fixture-next','replacement accepts independently');
reset role;
select is((select count(*)::int from public.occurrence_compensation_acceptances
 where occurrence_id='d1700000-0000-4000-8000-000000000014'),2,'replacement has a separate immutable acceptance');
select set_config('request.jwt.claim.sub','d1700000-0000-4000-8000-000000000002',true);
set local role authenticated;
select is(public.transition_occurrence_visit('d1700000-0000-4000-8000-000000000010','arrive'),'arrived','accepted cook arrives');
select is(public.transition_occurrence_visit('d1700000-0000-4000-8000-000000000011','arrive'),'arrived','second cook arrival');
select is(public.transition_occurrence_visit('d1700000-0000-4000-8000-000000000012','arrive'),'arrived','third cook arrival');
reset role;
select set_config('request.jwt.claim.sub','d1700000-0000-4000-8000-000000000001',true);
set local role authenticated;
select is(public.transition_occurrence_visit('d1700000-0000-4000-8000-000000000010','verify'),'verified','customer confirms arrival');
select is(public.transition_occurrence_visit('d1700000-0000-4000-8000-000000000011','verify'),'verified','customer confirms cancellation visit arrival');
select is(public.transition_occurrence_visit('d1700000-0000-4000-8000-000000000011','cancel','Customer cancellation'),'cancelled','customer cancels after confirmed arrival');
select is(public.transition_occurrence_visit('d1700000-0000-4000-8000-000000000011','cancel','Customer cancellation'),'cancelled','cancellation retry is idempotent');
select is(public.transition_occurrence_visit('d1700000-0000-4000-8000-000000000012','cancel','Customer cancellation'),'exception','unconfirmed arrival is sent for admin review');
select is(public.transition_occurrence_visit('d1700000-0000-4000-8000-000000000013','cancel','Customer cancellation'),'cancelled','cancellation before arrival succeeds');
reset role;
select set_config('request.jwt.claim.sub','d1700000-0000-4000-8000-000000000002',true);
set local role authenticated;
select is(public.transition_occurrence_visit('d1700000-0000-4000-8000-000000000010','start'),'in_progress','verified visit starts');
select is(public.transition_occurrence_visit('d1700000-0000-4000-8000-000000000010','complete'),'completed','verified visit completes');
reset role;
select is((select entry_type from public.occurrence_earnings_ledger where occurrence_id='d1700000-0000-4000-8000-000000000010'),
 'completed_service','completion creates a blocked ledger entry');
select is((select policy_version from public.occurrence_earnings_ledger where occurrence_id='d1700000-0000-4000-8000-000000000010'),
 '1.0','completion retains accepted policy');
select is((select entry_type from public.occurrence_earnings_ledger where occurrence_id='d1700000-0000-4000-8000-000000000011'),
 'customer_cancellation','confirmed arrival cancellation has separate entry');
select is((select count(*)::int from public.occurrence_earnings_ledger where occurrence_id in
 ('d1700000-0000-4000-8000-000000000012','d1700000-0000-4000-8000-000000000013')),0,'unconfirmed and pre-arrival cancellations create no earnings');
select is((select payable_paise from public.occurrence_earnings_ledger where occurrence_id='d1700000-0000-4000-8000-000000000011'),
 0::bigint,'unverified collection is never payable');
select throws_ok($$ update public.occurrence_earnings_ledger set payable_paise=100
 where occurrence_id='d1700000-0000-4000-8000-000000000011' $$,
 'P0001','Occurrence assignment events are immutable','ledger entries cannot be edited');
select ok(not has_table_privilege('authenticated','public.occurrence_earnings_ledger','select'),'ordinary users cannot read ledger directly');
select ok(not has_function_privilege('authenticated','public.transition_occurrence_visit_with_compensation(uuid,text,text)','execute'),'internal execution cannot be bypassed');
select ok(not has_function_privilege('service_role','public.record_cook_payout_for_visits(uuid,numeric,text,text,uuid,uuid[])','execute'),'old payout entry cannot bypass transfer confirmation');
select throws_ok($$ select public.record_confirmed_cook_payout_for_visits(
 null,0,'Test','Bank reference',null,array[]::uuid[],false) $$,
 'P0001','Transfer confirmation and evidence are required','unconfirmed transfers are rejected');
select throws_ok($$ select public.record_confirmed_cook_payout_for_visits(
 null,0,'Test',' ',null,array[]::uuid[],true) $$,
 'P0001','Transfer confirmation and evidence are required','missing transfer evidence is rejected');

select * from finish();
rollback;
