begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

insert into auth.users (id, email, raw_user_meta_data)
values ('a7000000-0000-4000-8000-000000000001', 'visit-identity@example.test',
  '{"account_type":"customer","full_name":"Visit Identity"}');
insert into public.customer_addresses
  (id, user_id, label, address_line_1, city, state, postal_code)
values ('a7000000-0000-4000-8000-000000000002', 'a7000000-0000-4000-8000-000000000001',
  'Home', '1 Test Street', 'Pune', 'Maharashtra', '411001');
insert into public.cook_profiles
  (id, display_name, supported_cuisines, service_postal_codes, available_weekdays,
   available_from, available_to, is_active)
values ('a7000000-0000-4000-8000-000000000003', 'Visit Identity Cook', array['North Indian'],
  array['411001'], array[1,2,3,4,5,6,7]::smallint[], '08:00', '20:00', true);
insert into public.customer_bookings
  (id, customer_id, address_id, cook_id, cook_name, party_size, schedule_type,
   subscription_start_date, weekdays, start_time, end_time, assignment_mode)
values ('a7000000-0000-4000-8000-000000000004', 'a7000000-0000-4000-8000-000000000001',
  'a7000000-0000-4000-8000-000000000002', 'a7000000-0000-4000-8000-000000000003',
  'Visit Identity Cook', 2, 'recurring', current_date - 90,
  array[1,2,3,4,5,6,7]::smallint[], '09:00', '10:00', 'choose');
insert into public.booking_visits (id, booking_id, service_date, started_at, completed_at)
values
 ('a7000000-0000-4000-8000-000000000007',
  'a7000000-0000-4000-8000-000000000004', current_date - 30, null, null),
 ('a7000000-0000-4000-8000-000000000010',
  'a7000000-0000-4000-8000-000000000004', current_date - 31, now() - interval '1 hour', now());
insert into public.booking_occurrences (id, booking_id, service_date, start_time, end_time)
values
  ('a7000000-0000-4000-8000-000000000005', 'a7000000-0000-4000-8000-000000000004',
    current_date + 2, '09:00', '10:00'),
  ('a7000000-0000-4000-8000-000000000006', 'a7000000-0000-4000-8000-000000000004',
    current_date + 2, '11:00', '12:00'),
  ('a7000000-0000-4000-8000-000000000011', 'a7000000-0000-4000-8000-000000000004',
    current_date - 30, '09:00', '10:00');
insert into public.booking_visits (id, occurrence_id, service_date, execution_status)
values
  ('a7000000-0000-4000-8000-000000000008',
    'a7000000-0000-4000-8000-000000000005', current_date + 2, 'cancelled'),
  ('a7000000-0000-4000-8000-000000000009',
    'a7000000-0000-4000-8000-000000000006', current_date + 2, 'cancelled');

select set_config('request.jwt.claim.sub', 'a7000000-0000-4000-8000-000000000001', true);
select throws_ok($$ select * from public.ensure_customer_booking_visit(
  'a7000000-0000-4000-8000-000000000004', current_date + 2) $$,
  'P0001', 'An individual visit exists for this booking and date; contact support',
  'legacy creation is blocked when occurrences exist on the same day');
select is((select count(*)::integer from public.booking_visits
  where service_date = current_date + 2 and
    (booking_id = 'a7000000-0000-4000-8000-000000000004' or occurrence_id in
      ('a7000000-0000-4000-8000-000000000005', 'a7000000-0000-4000-8000-000000000006'))),
  2, 'two same-day occurrence visits remain independent');
select is((select id from public.booking_visits
  where occurrence_id = 'a7000000-0000-4000-8000-000000000006'),
  'a7000000-0000-4000-8000-000000000009'::uuid, 'occurrence lookup returns its own visit');
select is((select count(*)::integer from public.booking_visits
  where booking_id = 'a7000000-0000-4000-8000-000000000004'
    and service_date = current_date + 2), 0, 'legacy lookup does not create a duplicate visit');
select is((select id from public.booking_visits
  where booking_id = 'a7000000-0000-4000-8000-000000000004'
    and service_date = current_date - 30),
  'a7000000-0000-4000-8000-000000000007'::uuid, 'historical visit remains readable');
select is((select total from public.historical_visit_classification_summary() where classification='safely_linked'),
  2::bigint, 'explicit occurrence links are classified separately');
select is((select total from public.historical_visit_classification_summary() where classification='completed_unlinked'),
  1::bigint, 'completed legacy history without an explicit link is retained');
select is((select total from public.historical_visit_classification_summary() where classification='ambiguous'),
  1::bigint, 'a date match alone remains ambiguous');
select is((select total from public.historical_visit_classification_summary() where classification='duplicate'),
  0::bigint, 'no explicit duplicate occurrence executions');
select is((select total from public.historical_visit_classification_summary() where classification='orphaned'),
  0::bigint, 'no orphaned visits');
select ok(not has_function_privilege('authenticated', 'public.historical_visit_classification_summary()', 'execute'),
  'customer and cook accounts cannot read the admin summary');
select throws_ok($sql$
  insert into public.booking_visits (booking_id, service_date)
  values ('a7000000-0000-4000-8000-000000000004', current_date + 3)
$sql$, 'P0001', 'Individual visits exist for this booking; legacy execution is read-only',
  'legacy creation is blocked even on a different date');
select throws_ok($sql$
  update public.booking_visits set started_at = now()
  where id = 'a7000000-0000-4000-8000-000000000007'
$sql$, 'P0001', 'An individual visit exists for this booking and date; contact support',
  'ambiguous legacy execution remains read-only');
select throws_ok($sql$
  insert into public.booking_visit_codes (visit_id, start_otp, end_otp)
  values ('a7000000-0000-4000-8000-000000000007', '123456', '654321')
$sql$, 'P0001', 'Individual visits exist for this booking; legacy execution is read-only',
  'legacy verification codes cannot be generated for occurrence-backed bookings');

select throws_ok($sql$
  insert into public.booking_visits (booking_id, service_date)
  values ('a7000000-0000-4000-8000-000000000004', current_date + 2)
$sql$, 'P0001', 'An individual visit exists for this booking and date; contact support', 'legacy execution cannot duplicate an occurrence');
select throws_ok($sql$
  insert into public.booking_visits (occurrence_id, service_date, execution_status)
  values ('a7000000-0000-4000-8000-000000000005', current_date + 2, 'cancelled')
$sql$, '23505', null, 'duplicate occurrence visit is rejected');
select throws_ok($sql$
  insert into public.booking_visits (occurrence_id, service_date, execution_status)
  values ('a7000000-0000-4000-8000-000000000099', current_date + 2, 'cancelled')
$sql$, '23503', null, 'unknown occurrence is rejected');
select throws_ok($sql$
  update public.booking_visits set service_date = current_date + 3
  where id = 'a7000000-0000-4000-8000-000000000008'
$sql$, '23503', null, 'visit date must match its occurrence');
select throws_ok($sql$
  insert into public.booking_visits (booking_id, occurrence_id, service_date)
  values ('a7000000-0000-4000-8000-000000000004',
    'a7000000-0000-4000-8000-000000000005', current_date + 2)
$sql$, '23514', null, 'both identity types cannot be set');
select throws_ok($sql$
  insert into public.booking_visits (service_date) values (current_date + 2)
$sql$, '23514', null, 'a visit must have an identity');
select throws_ok($sql$
  update public.booking_visits set occurrence_id = 'a7000000-0000-4000-8000-000000000006'
  where id = 'a7000000-0000-4000-8000-000000000008'
$sql$, 'P0001', 'Visit identity cannot be changed', 'occurrence identity is immutable');
select throws_ok($sql$
  delete from public.booking_occurrences where id = 'a7000000-0000-4000-8000-000000000005'
$sql$, '23503', null, 'an occurrence referenced by a visit cannot be deleted');
insert into public.booking_visit_codes (visit_id, start_otp, end_otp)
values ('a7000000-0000-4000-8000-000000000008', '123456', '654321');
select is((select count(*)::integer from public.booking_visit_codes
  where visit_id = 'a7000000-0000-4000-8000-000000000008'), 1,
  'existing visit-id foreign keys accept occurrence visits');

set local role authenticated;
select is((select count(*)::integer from public.booking_visits
  where occurrence_id = 'a7000000-0000-4000-8000-000000000005'), 0,
  'existing customer policies do not expose occurrence visits');
reset role;
set local role service_role;
select throws_ok($sql$
  insert into public.booking_visits (occurrence_id, service_date)
  values ('a7000000-0000-4000-8000-000000000005', current_date + 2)
$sql$, '42501', 'Occurrence visit writes are not enabled',
  'application role cannot create occurrence visits');
select throws_ok($sql$
  update public.booking_visits set arrived_at = now()
  where occurrence_id = 'a7000000-0000-4000-8000-000000000005'
$sql$, '42501', 'Occurrence visit writes are not enabled',
  'application role cannot update occurrence visits');
select throws_ok($sql$
  delete from public.booking_visits
  where occurrence_id = 'a7000000-0000-4000-8000-000000000005'
$sql$, '42501', 'Occurrence visit writes are not enabled',
  'application role cannot delete occurrence visits');
reset role;

select * from finish();
rollback;
