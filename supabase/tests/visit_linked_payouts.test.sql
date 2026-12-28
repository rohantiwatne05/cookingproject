begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

insert into auth.users (id, email, raw_user_meta_data) values
 ('a2000000-0000-4000-8000-000000000001', 'payout-customer@example.test', '{"account_type":"customer","full_name":"Payout Customer"}'),
 ('a2000000-0000-4000-8000-000000000002', 'payout-cook@example.test', '{}'),
 ('a2000000-0000-4000-8000-000000000003', 'payout-admin@example.test', '{}'),
 ('a2000000-0000-4000-8000-000000000004', 'payout-other-cook@example.test', '{}');
insert into public.customer_addresses (id, user_id, label, address_line_1, city, state, postal_code)
values ('a2000000-0000-4000-8000-000000000005','a2000000-0000-4000-8000-000000000001',
 'Home','1 Test Street','Pune','Maharashtra','411001');
insert into public.cook_profiles
 (id, display_name, supported_cuisines, service_postal_codes, available_weekdays, available_from, available_to, is_active)
values ('a2000000-0000-4000-8000-000000000002','Payout Cook',array['North Indian'],
 array['411001'],array[1,2,3,4,5,6,7]::smallint[],'08:00','20:00',true);
insert into public.customer_bookings
 (id, customer_id, address_id, cook_id, cook_name, party_size, schedule_type,
  subscription_start_date, weekdays, start_time, end_time, assignment_mode)
values ('a2000000-0000-4000-8000-000000000006','a2000000-0000-4000-8000-000000000001',
 'a2000000-0000-4000-8000-000000000005','a2000000-0000-4000-8000-000000000002',
 'Payout Cook',2,'recurring',current_date - 14,array[1,2,3,4,5]::smallint[],'09:00','10:00','auto');
update public.cook_payout_visit_policy set linked_visits_from = statement_timestamp() - interval '1 day';
insert into public.booking_visits (id, booking_id, service_date, started_at, completed_at) values
 ('a2000000-0000-4000-8000-000000000007','a2000000-0000-4000-8000-000000000006',current_date - 1, now() - interval '2 hours', now() - interval '1 hour'),
 ('a2000000-0000-4000-8000-000000000008','a2000000-0000-4000-8000-000000000006',current_date - 2, now() - interval '3 hours', now() - interval '2 hours'),
 ('a2000000-0000-4000-8000-000000000009','a2000000-0000-4000-8000-000000000006',current_date - 3, now() - interval '3 days', now() - interval '2 days'),
 ('a2000000-0000-4000-8000-000000000010','a2000000-0000-4000-8000-000000000006',current_date, null, null);
insert into public.cook_payouts (id, cook_id, amount, period_label, recorded_by)
values ('a2000000-0000-4000-8000-000000000011','a2000000-0000-4000-8000-000000000002',
 1234,'Historical payout','a2000000-0000-4000-8000-000000000003');

select ok(not has_table_privilege('service_role', 'public.cook_payouts', 'insert'),
 'service role cannot bypass visit linkage with direct payout inserts');
select ok(not has_function_privilege('authenticated',
 'public.record_cook_payout_for_visits(uuid,numeric,text,text,uuid,uuid[])','execute'),
 'authenticated users cannot record payouts');
set local role service_role;
select is((select count(*)::int from public.unpaid_cook_payout_visits()), 2,
 'only completed visits after the cutover are offered');
select throws_ok($$ select public.record_confirmed_cook_payout_for_visits(
 'a2000000-0000-4000-8000-000000000002',100,'test','Bank reference',
 'a2000000-0000-4000-8000-000000000003',array['a2000000-0000-4000-8000-000000000009']::uuid[],true) $$,
 'P0001','One or more visits cannot be included in this payout','legacy visit is blocked');
select throws_ok($$ select public.record_confirmed_cook_payout_for_visits(
 'a2000000-0000-4000-8000-000000000002',100,'test','Bank reference',
 'a2000000-0000-4000-8000-000000000003',array['a2000000-0000-4000-8000-000000000010']::uuid[],true) $$,
 'P0001','One or more visits cannot be included in this payout','unfinished visit is blocked');
select throws_ok($$ select public.record_confirmed_cook_payout_for_visits(
 'a2000000-0000-4000-8000-000000000004',100,'test','Bank reference',
 'a2000000-0000-4000-8000-000000000003',array['a2000000-0000-4000-8000-000000000007']::uuid[],true) $$,
 'P0001','One or more visits cannot be included in this payout','a different cook cannot receive this visit');
select throws_ok($$ select public.record_confirmed_cook_payout_for_visits(
 'a2000000-0000-4000-8000-000000000002',100,'test','Bank reference',
 'a2000000-0000-4000-8000-000000000003',array['a2000000-0000-4000-8000-000000000007','a2000000-0000-4000-8000-000000000007']::uuid[],true) $$,
 'P0001','Invalid payout details','duplicate visits in a payout are rejected');
create temporary table created_payout as
select public.record_confirmed_cook_payout_for_visits(
 'a2000000-0000-4000-8000-000000000002',100,'First payout','Bank reference',
 'a2000000-0000-4000-8000-000000000003',array['a2000000-0000-4000-8000-000000000007']::uuid[],true) as id;
select is((select count(*)::int from public.unpaid_cook_payout_visits()), 1,
 'paid visits are no longer offered');
select throws_ok($$ select public.record_confirmed_cook_payout_for_visits(
 'a2000000-0000-4000-8000-000000000002',100,'Duplicate','Bank reference',
 'a2000000-0000-4000-8000-000000000003',array['a2000000-0000-4000-8000-000000000007','a2000000-0000-4000-8000-000000000008']::uuid[],true) $$,
 'P0001','One or more visits cannot be included in this payout','mixed paid and unpaid visits fail atomically');
select is((select count(*)::int from public.cook_payout_visits), 1, 'failed payout creates no extra links');
select is((select count(*)::int from public.cook_payouts), 2, 'failed payout creates no payout record');
select is((select amount from public.cook_payouts where id = 'a2000000-0000-4000-8000-000000000011'),
 1234::numeric, 'historical payout is unchanged');
select * from finish();
rollback;
