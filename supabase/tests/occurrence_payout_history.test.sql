begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

insert into auth.users (id,email,raw_user_meta_data) values
 ('d1600000-0000-4000-8000-000000000001','task16-customer@example.test','{"account_type":"customer","full_name":"History Customer"}'),
 ('d1600000-0000-4000-8000-000000000002','task16-cook@example.test','{}'),
 ('d1600000-0000-4000-8000-000000000003','task16-other@example.test','{}'),
 ('d1600000-0000-4000-8000-000000000004','task16-admin@example.test','{}');
insert into public.cook_profiles
 (id,display_name,supported_cuisines,service_postal_codes,available_weekdays,available_from,available_to,is_active)
values
 ('d1600000-0000-4000-8000-000000000002','History Cook',array['North Indian'],array['411001'],
  array[1,2,3,4,5,6,7]::smallint[],'00:00','23:59',true),
 ('d1600000-0000-4000-8000-000000000003','Other Cook',array['North Indian'],array['411001'],
  array[1,2,3,4,5,6,7]::smallint[],'00:00','23:59',true);
insert into public.customer_addresses (id,user_id,label,address_line_1,city,state,postal_code)
values ('d1600000-0000-4000-8000-000000000005','d1600000-0000-4000-8000-000000000001',
 'Home','Test street','Pune','Maharashtra','411001');
insert into public.customer_bookings
 (id,customer_id,address_id,cook_id,cook_name,party_size,schedule_type,
  subscription_start_date,weekdays,start_time,end_time,assignment_mode)
select booking,'d1600000-0000-4000-8000-000000000001','d1600000-0000-4000-8000-000000000005',
 'd1600000-0000-4000-8000-000000000002','History Cook',2,'recurring',
 (statement_timestamp() at time zone 'Asia/Kolkata')::date - 1,
 array[1,2,3,4,5,6,7]::smallint[],'00:00','01:00','choose'
from unnest(array[
 'd1600000-0000-4000-8000-000000000007',
 'd1600000-0000-4000-8000-000000000014',
 'd1600000-0000-4000-8000-000000000017'
]::uuid[]) booking;
insert into public.customer_bookings
 (id,customer_id,address_id,cook_id,cook_name,party_size,schedule_type,
  service_date,start_time,end_time,assignment_mode)
values ('d1600000-0000-4000-8000-000000000024','d1600000-0000-4000-8000-000000000001',
 'd1600000-0000-4000-8000-000000000005','d1600000-0000-4000-8000-000000000003',
 'Other Cook',2,'one_time',(statement_timestamp() at time zone 'Asia/Kolkata')::date,
 '06:00','07:00','choose');
insert into public.booking_quotes
 (booking_id,customer_id,request_id,request_details,currency,frequency,selected_items,
  service_duration_minutes,pricing_key,pricing_updated_at,base_price,per_visit_price,visit_count,total)
values ('d1600000-0000-4000-8000-000000000024','d1600000-0000-4000-8000-000000000001',
 'd1600000-0000-4000-8000-000000000023','{}','INR','one_time',
 '[{"kind":"dish","quantity":1}]',60,'fixture',clock_timestamp(),200,200,1,200);
insert into public.booking_visits (id,booking_id,service_date,started_at,completed_at,completed_by_cook_id)
values
 ('d1600000-0000-4000-8000-000000000015','d1600000-0000-4000-8000-000000000014',
  (statement_timestamp() at time zone 'Asia/Kolkata')::date,clock_timestamp()-interval '2 seconds',
  clock_timestamp()-interval '1 second','d1600000-0000-4000-8000-000000000002'),
 ('d1600000-0000-4000-8000-000000000018','d1600000-0000-4000-8000-000000000017',
  (statement_timestamp() at time zone 'Asia/Kolkata')::date,clock_timestamp()-interval '2 seconds',
  clock_timestamp()-interval '1 second','d1600000-0000-4000-8000-000000000002');
select set_config('request.jwt.claim.sub','d1600000-0000-4000-8000-000000000004',true);
select set_config('rasoigo.occurrence_event_reason','Fixture',true);
insert into public.booking_occurrences (id,booking_id,service_date,start_time,end_time,status,assigned_cook_id)
values
 ('d1600000-0000-4000-8000-000000000008','d1600000-0000-4000-8000-000000000007',
  (statement_timestamp() at time zone 'Asia/Kolkata')::date,'00:00','01:00','scheduled','d1600000-0000-4000-8000-000000000002'),
 ('d1600000-0000-4000-8000-000000000009','d1600000-0000-4000-8000-000000000007',
  (statement_timestamp() at time zone 'Asia/Kolkata')::date,'01:00','02:00','scheduled','d1600000-0000-4000-8000-000000000002'),
 ('d1600000-0000-4000-8000-000000000010','d1600000-0000-4000-8000-000000000007',
  (statement_timestamp() at time zone 'Asia/Kolkata')::date,'02:00','03:00','scheduled','d1600000-0000-4000-8000-000000000002'),
 ('d1600000-0000-4000-8000-000000000019','d1600000-0000-4000-8000-000000000017',
  (statement_timestamp() at time zone 'Asia/Kolkata')::date,'04:00','05:00','scheduled','d1600000-0000-4000-8000-000000000002'),
 ('d1600000-0000-4000-8000-000000000026','d1600000-0000-4000-8000-000000000007',
  (statement_timestamp() at time zone 'Asia/Kolkata')::date,'05:00','06:00','scheduled','d1600000-0000-4000-8000-000000000002'),
 ('d1600000-0000-4000-8000-000000000025','d1600000-0000-4000-8000-000000000024',
  (statement_timestamp() at time zone 'Asia/Kolkata')::date,'06:00','07:00','scheduled','d1600000-0000-4000-8000-000000000003');
update public.booking_occurrences set start_time='02:10',end_time='03:10'
where id='d1600000-0000-4000-8000-000000000010';

select set_config('request.jwt.claim.sub','d1600000-0000-4000-8000-000000000002',true);
set local role authenticated;
select public.accept_occurrence_assignment('d1600000-0000-4000-8000-000000000008','1.0');
select public.accept_occurrence_assignment('d1600000-0000-4000-8000-000000000010','1.0');
select is(public.transition_occurrence_visit('d1600000-0000-4000-8000-000000000008','arrive'),'arrived','assigned cook arrives');
select set_config('request.jwt.claim.sub','d1600000-0000-4000-8000-000000000001',true);
select is(public.transition_occurrence_visit('d1600000-0000-4000-8000-000000000008','verify'),'verified','customer verifies');
select set_config('request.jwt.claim.sub','d1600000-0000-4000-8000-000000000002',true);
select is(public.transition_occurrence_visit('d1600000-0000-4000-8000-000000000008','start'),'in_progress','verified service starts');
select is(public.transition_occurrence_visit('d1600000-0000-4000-8000-000000000008','complete'),'completed','service completes');
select is(public.transition_occurrence_visit('d1600000-0000-4000-8000-000000000010','arrive'),'arrived','rescheduled visit arrives');
select is(public.transition_occurrence_visit('d1600000-0000-4000-8000-000000000010','raise_exception','Review'),'exception','exception recorded');
reset role;
set local role service_role;
select is(public.admin_transition_occurrence_visit('d1600000-0000-4000-8000-000000000010','resolve',
 'd1600000-0000-4000-8000-000000000004','Reviewed'),'arrived','admin resolves with reason');
reset role;
select set_config('request.jwt.claim.sub','d1600000-0000-4000-8000-000000000001',true);
set local role authenticated;
select is(public.transition_occurrence_visit('d1600000-0000-4000-8000-000000000010','verify'),'verified','resolved visit is verified');
select is(public.transition_occurrence_visit('d1600000-0000-4000-8000-000000000009','cancel','Customer request'),'cancelled','one occurrence is cancelled');
select set_config('request.jwt.claim.sub','d1600000-0000-4000-8000-000000000002',true);
select is(public.transition_occurrence_visit('d1600000-0000-4000-8000-000000000010','start'),'in_progress','resolved visit starts');
select is(public.transition_occurrence_visit('d1600000-0000-4000-8000-000000000010','complete'),'completed','resolved visit completes');
select is((select count(*)::int from public.my_service_history()
 where occurrence_id in ('d1600000-0000-4000-8000-000000000008','d1600000-0000-4000-8000-000000000010')
 and status='completed'),2,'each same-day completion appears once in cook history');
select is((select status from public.my_service_history()
 where occurrence_id='d1600000-0000-4000-8000-000000000009'),'cancelled','cancelled visit retains its status');
select ok((select exception_resolved from public.my_service_history()
 where occurrence_id='d1600000-0000-4000-8000-000000000010'),'resolved exception remains visible');
select is((select scheduled_start from public.my_service_history()
 where occurrence_id='d1600000-0000-4000-8000-000000000010'),'02:10'::time,'history uses the rescheduled interval');
select is((select customer_name from public.my_service_history()
 where occurrence_id='d1600000-0000-4000-8000-000000000008'),null::text,'cook history does not expose customer names');
select is((select review_state from public.my_occurrence_earnings_review()
 where occurrence_id='d1600000-0000-4000-8000-000000000008'),
 'blocked_missing_quote','completed occurrence without a quote is not payable');
select is((select review_state from public.my_occurrence_earnings_review()
 where occurrence_id='d1600000-0000-4000-8000-000000000009'),
 'cancelled','cancelled occurrence is not payable');
select is((select review_state from public.my_occurrence_earnings_review()
 where occurrence_id='d1600000-0000-4000-8000-000000000026'),
 null::text,'an unstarted occurrence has no cook earnings record');
select set_config('request.jwt.claim.sub','d1600000-0000-4000-8000-000000000003',true);
select is((select count(*)::int from public.my_service_history()
 where occurrence_id='d1600000-0000-4000-8000-000000000008'),0,'another cook cannot see the visit');
select is((select count(*)::int from public.my_occurrence_earnings_review()
 where occurrence_id='d1600000-0000-4000-8000-000000000008'),0,'another cook cannot see earnings');
select public.accept_occurrence_assignment('d1600000-0000-4000-8000-000000000025','1.0');
select is(public.transition_occurrence_visit('d1600000-0000-4000-8000-000000000025','arrive'),'arrived','second cook arrives');
select set_config('request.jwt.claim.sub','d1600000-0000-4000-8000-000000000001',true);
select is(public.transition_occurrence_visit('d1600000-0000-4000-8000-000000000025','verify'),'verified','customer verifies second cook');
select set_config('request.jwt.claim.sub','d1600000-0000-4000-8000-000000000003',true);
select is(public.transition_occurrence_visit('d1600000-0000-4000-8000-000000000025','start'),'in_progress','second cook starts');
select is(public.transition_occurrence_visit('d1600000-0000-4000-8000-000000000025','complete'),'completed','second cook completes');
select is((select review_state from public.my_occurrence_earnings_review()
 where occurrence_id='d1600000-0000-4000-8000-000000000025'),
 'blocked_compensation_policy','a valid quote does not invent an immutable compensation policy');
reset role;
select ok(not has_function_privilege('authenticated','public.admin_service_history()','execute'),'admin history is restricted');
select ok(not has_function_privilege('authenticated','public.admin_occurrence_payout_review()','execute'),'admin earnings review is restricted');
select ok(not has_function_privilege('authenticated','public.record_cook_payout_for_visits(uuid,numeric,text,text,uuid,uuid[])','execute'),'ordinary users cannot record payouts');
set local role service_role;
select is((select count(*)::int from public.admin_service_history()
 where occurrence_id='d1600000-0000-4000-8000-000000000008'),1,'admin sees each occurrence once');
select is((select count(*)::int from public.admin_service_history()
 where booking_id='d1600000-0000-4000-8000-000000000017' and ambiguous_history),2,
 'mixed records remain distinct and are flagged without inferred linkage');
select is((select review_state from public.admin_occurrence_payout_review()
 where occurrence_id='d1600000-0000-4000-8000-000000000019'),
 'ambiguous_legacy','mixed historical records are blocked for review');
select is((select review_state from public.admin_occurrence_payout_review()
 where occurrence_id='d1600000-0000-4000-8000-000000000026'),
 'pending','unstarted individual visits remain pending, not payable');
select is((select total from public.admin_occurrence_payout_reconciliation()
 where classification='legacy_occurrence_overlap'),1::bigint,'reconciliation counts potential overlaps');
select is((select total from public.admin_occurrence_payout_reconciliation()
 where classification='completed_without_earnings'),3::bigint,'completed visits missing earnings are counted');
select is((select total from public.admin_occurrence_payout_reconciliation()
 where classification='duplicate_payout_references'),0::bigint,'reconciliation checks duplicate payout references');
select is((select total from public.admin_occurrence_payout_reconciliation()
 where classification='paid_reported_unpaid'),0::bigint,'reconciliation checks paid-versus-unpaid consistency');
select is((select count(*)::int from public.unpaid_cook_payout_visits()
 where visit_id='d1600000-0000-4000-8000-000000000018'),0,'ambiguous legacy visit is not offered for payout');
select throws_ok($$ select public.record_confirmed_cook_payout_for_visits(
 'd1600000-0000-4000-8000-000000000002',100,'Test','Bank reference',
 'd1600000-0000-4000-8000-000000000004',
 array[(select id from public.booking_visits where occurrence_id='d1600000-0000-4000-8000-000000000008')],true) $$,
 'P0001','One or more visits cannot be included in this payout','occurrence cannot bypass missing compensation policy');
select throws_ok($$ select public.record_confirmed_cook_payout_for_visits(
 'd1600000-0000-4000-8000-000000000002',100,'Test','Bank reference',
 'd1600000-0000-4000-8000-000000000004',array['d1600000-0000-4000-8000-000000000018']::uuid[],true) $$,
 'P0001','Legacy visit overlaps individual-visit history; admin review is required','ambiguous legacy payout is rejected atomically');
select lives_ok($$ select public.record_confirmed_cook_payout_for_visits(
 'd1600000-0000-4000-8000-000000000002',100,'Legacy','Bank reference',
 'd1600000-0000-4000-8000-000000000004',array['d1600000-0000-4000-8000-000000000015']::uuid[],true) $$,
 'legacy-only payouts remain available');
select throws_ok($$ select public.record_confirmed_cook_payout_for_visits(
 'd1600000-0000-4000-8000-000000000002',100,'Legacy','Bank reference',
 'd1600000-0000-4000-8000-000000000004',array['d1600000-0000-4000-8000-000000000015']::uuid[],true) $$,
 'P0001','One or more visits cannot be included in this payout','legacy duplicate payout is prevented');
reset role;
select is((select count(*)::int from public.cook_payouts where period_label='Legacy'),1,'only one legacy payout is recorded');
select ok((select transfer_confirmed_at is not null from public.cook_payouts where period_label='Legacy'),'new payout records the confirmed transfer time');
insert into public.cook_payouts (id,cook_id,amount,period_label,recorded_by)
values ('d1600000-0000-4000-8000-000000000030','d1600000-0000-4000-8000-000000000002',
 1,'Guard fixture','d1600000-0000-4000-8000-000000000004');
select throws_ok($$ insert into public.cook_payout_visits (payout_id,visit_id)
 values ('d1600000-0000-4000-8000-000000000030',
  (select id from public.booking_visits where occurrence_id='d1600000-0000-4000-8000-000000000008')) $$,
 'P0001','Occurrence payouts require an approved immutable compensation policy',
 'the payout-link guard blocks occurrence visits even through direct writes');
select throws_ok($$ insert into public.historical_visit_reconciliations (visit_id,decision,evidence,reviewed_by)
 values ((select id from public.booking_visits where occurrence_id='d1600000-0000-4000-8000-000000000008'),
  'verified_unpaid','Reviewed evidence','d1600000-0000-4000-8000-000000000004') $$,
 'P0001','Individual-visit history requires separate admin review',
 'legacy reconciliation cannot be used to approve an occurrence payout');
select throws_ok($$ insert into public.historical_visit_reconciliations (visit_id,decision,evidence,reviewed_by)
 values ('d1600000-0000-4000-8000-000000000018',
  'verified_unpaid','Reviewed evidence','d1600000-0000-4000-8000-000000000004') $$,
 'P0001','Individual-visit history requires separate admin review',
 'legacy reconciliation cannot silently approve ambiguous history');
set local role service_role;
select is((select total from public.admin_occurrence_payout_reconciliation()
 where classification='payout_without_visit_link'),1::bigint,'unlinked recorded payouts are reported');
reset role;
select is((select count(*)::int from public.booking_occurrence_execution_events
 where occurrence_id='d1600000-0000-4000-8000-000000000010'
 and previous_status='exception' and reason='Reviewed'),1,'exception resolution has an audit reason');
select set_config('request.jwt.claim.sub','d1600000-0000-4000-8000-000000000004',true);
insert into public.booking_occurrences (id,booking_id,service_date,start_time,end_time)
values ('d1600000-0000-4000-8000-000000000027','d1600000-0000-4000-8000-000000000024',
 (statement_timestamp() at time zone 'Asia/Kolkata')::date,'07:00','08:00');
set local role service_role;
select is((select review_state from public.admin_occurrence_payout_review()
 where occurrence_id='d1600000-0000-4000-8000-000000000025'),
 'blocked_quote_mismatch','a visit count exceeding the immutable quote is flagged');
reset role;
update public.booking_visits set completed_by_cook_id='d1600000-0000-4000-8000-000000000003'
where occurrence_id='d1600000-0000-4000-8000-000000000008';
set local role service_role;
select is((select review_state from public.admin_occurrence_payout_review()
 where occurrence_id='d1600000-0000-4000-8000-000000000008'),
 'inconsistent_completion','wrong completion attribution is blocked');
select is((select status from public.admin_service_history()
 where occurrence_id='d1600000-0000-4000-8000-000000000008'),
 'exception','inconsistent completion is not displayed as a valid completed visit');
reset role;

select * from finish();
rollback;
