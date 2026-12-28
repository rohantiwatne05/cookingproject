begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

insert into auth.users (id, email, raw_user_meta_data) values
 ('b2000000-0000-4000-8000-000000000001', 'reconcile-customer@example.test', '{"account_type":"customer","full_name":"Customer"}'),
 ('b2000000-0000-4000-8000-000000000002', 'reconcile-cook@example.test', '{}'),
 ('b2000000-0000-4000-8000-000000000003', 'reconcile-admin@example.test', '{}');
insert into public.customer_addresses (id, user_id, label, address_line_1, city, state, postal_code)
values ('b2000000-0000-4000-8000-000000000004','b2000000-0000-4000-8000-000000000001','Home','1 Test Street','Pune','Maharashtra','411001');
insert into public.cook_profiles (id,display_name,supported_cuisines,service_postal_codes,available_weekdays,available_from,available_to,is_active)
values ('b2000000-0000-4000-8000-000000000002','Cook',array['North Indian'],array['411001'],array[1,2,3,4,5,6,7]::smallint[],'08:00','20:00',true);
insert into public.customer_bookings (id,customer_id,address_id,cook_id,cook_name,party_size,schedule_type,subscription_start_date,weekdays,start_time,end_time,assignment_mode)
values ('b2000000-0000-4000-8000-000000000005','b2000000-0000-4000-8000-000000000001','b2000000-0000-4000-8000-000000000004','b2000000-0000-4000-8000-000000000002','Cook',2,'recurring',current_date-14,array[1,2,3,4,5]::smallint[],'09:00','10:00','auto');
update public.cook_payout_visit_policy set linked_visits_from = now() - interval '1 day';
insert into public.booking_visits (id,booking_id,service_date,started_at,completed_at) values
 ('b2000000-0000-4000-8000-000000000006','b2000000-0000-4000-8000-000000000005',current_date-3,now()-interval '3 days',now()-interval '2 days'),
 ('b2000000-0000-4000-8000-000000000007','b2000000-0000-4000-8000-000000000005',current_date-4,now()-interval '4 days',now()-interval '3 days');
insert into public.cook_payouts (id,cook_id,amount,period_label,recorded_by)
values ('b2000000-0000-4000-8000-000000000008','b2000000-0000-4000-8000-000000000002',100,'Old payout','b2000000-0000-4000-8000-000000000003');

select ok(not has_function_privilege('authenticated','public.reconcile_historical_visit(uuid,text,text,boolean,uuid)','execute'),'ordinary users cannot reconcile');
set local role service_role;
select is((select count(*)::int from public.historical_visits_for_reconciliation() where booking_id='b2000000-0000-4000-8000-000000000005'),2,'unlinked historical visits require review');
select is((select count(*)::int from public.unpaid_cook_payout_visits() where booking_id='b2000000-0000-4000-8000-000000000005'),0,'unreviewed visits remain blocked');
select throws_ok($$ select public.reconcile_historical_visit('b2000000-0000-4000-8000-000000000006','verified_unpaid','Bank review 123',false,'b2000000-0000-4000-8000-000000000003') $$,
 'P0001','An explicit decision, evidence and attestation are required','attestation is mandatory');
select throws_ok($$ select public.reconcile_historical_visit('b2000000-0000-4000-8000-000000000006','verified_unpaid','short',true,'b2000000-0000-4000-8000-000000000003') $$,
 'P0001','An explicit decision, evidence and attestation are required','evidence is mandatory');
select lives_ok($$ select public.reconcile_historical_visit('b2000000-0000-4000-8000-000000000006','verified_unpaid','Bank review 123',true,'b2000000-0000-4000-8000-000000000003') $$,'verified unpaid visit is released');
select lives_ok($$ select public.reconcile_historical_visit('b2000000-0000-4000-8000-000000000007','verified_paid','Bank transfer 456',true,'b2000000-0000-4000-8000-000000000003') $$,'verified paid visit is blocked');
select is((select count(*)::int from public.unpaid_cook_payout_visits() where booking_id='b2000000-0000-4000-8000-000000000005'),1,'only verified unpaid visit is offered');
select throws_ok($$ select public.reconcile_historical_visit('b2000000-0000-4000-8000-000000000007','verified_unpaid','Other review 123',true,'b2000000-0000-4000-8000-000000000003') $$,
 'P0001','Visit has already been paid or reconciled','paid decision cannot be reversed into an unpaid visit');
select throws_ok($$ select public.record_confirmed_cook_payout_for_visits('b2000000-0000-4000-8000-000000000002',100,'Paid before','Bank reference','b2000000-0000-4000-8000-000000000003',array['b2000000-0000-4000-8000-000000000007']::uuid[],true) $$,
 'P0001','One or more visits cannot be included in this payout','verified paid visit cannot be paid again');
select lives_ok($$ select public.record_confirmed_cook_payout_for_visits('b2000000-0000-4000-8000-000000000002',100,'New payout','Bank reference','b2000000-0000-4000-8000-000000000003',array['b2000000-0000-4000-8000-000000000006']::uuid[],true) $$,'verified unpaid visit can be paid');
select throws_ok($$ select public.record_confirmed_cook_payout_for_visits('b2000000-0000-4000-8000-000000000002',100,'Duplicate','Bank reference','b2000000-0000-4000-8000-000000000003',array['b2000000-0000-4000-8000-000000000006']::uuid[],true) $$,
 'P0001','One or more visits cannot be included in this payout','new payout cannot be duplicated');
select is((select amount from public.cook_payouts where id='b2000000-0000-4000-8000-000000000008'),100::numeric,'historical payout is unchanged');
select is((select count(*)::int from public.historical_visit_reconciliations where reviewed_by='b2000000-0000-4000-8000-000000000003' and reviewed_at is not null),2,'review decisions are audited');
select * from finish();
rollback;
