begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(23);

insert into auth.users (id, email, raw_user_meta_data) values
 ('eb000000-0000-4000-8000-000000000001', 'leave-sql-customer@example.test', '{"account_type":"customer","full_name":"Test Customer"}'),
 ('eb000000-0000-4000-8000-000000000002', 'leave-sql-cook@example.test', '{}'),
 ('eb000000-0000-4000-8000-000000000003', 'leave-sql-admin@example.test', '{}'),
 ('eb000000-0000-4000-8000-000000000004', 'leave-sql-other@example.test', '{}');
insert into public.service_areas (id, name, city, state, postal_codes, is_active)
values ('eb000000-0000-4000-8000-000000000005', 'Leave Test', 'Pune', 'Maharashtra', array['454548'], true);
insert into public.customer_addresses
 (id, user_id, label, address_line_1, city, state, postal_code, service_area_id)
values ('eb000000-0000-4000-8000-000000000006', 'eb000000-0000-4000-8000-000000000001',
 'Home', '1 Test Street', 'Pune', 'Maharashtra', '454548', 'eb000000-0000-4000-8000-000000000005');
insert into public.cook_profiles
 (id, display_name, supported_cuisines, can_cook_non_veg, service_postal_codes, available_weekdays,
  available_from, available_to, evening_available_from, evening_available_to, is_active)
values ('eb000000-0000-4000-8000-000000000002', 'Leave Cook', array['North Indian'], true,
 array['454548'], array[1,2,3,4,5,6,7]::smallint[], '08:00', '12:00', '16:00', '20:00', true);
insert into public.cook_profiles
 (display_name, supported_cuisines, can_cook_non_veg, service_postal_codes, available_weekdays,
  available_from, available_to, is_active)
select 'Leave Helper ' || n, array['North Indian'], n <= 2, array['454548'],
 array[1,2,3,4,5,6,7]::smallint[], '08:00', '18:00', true from generate_series(1,10) n;
insert into public.cook_service_areas (cook_id, service_area_id)
values ('eb000000-0000-4000-8000-000000000002','eb000000-0000-4000-8000-000000000005');
update public.cook_profiles set primary_service_area_id = 'eb000000-0000-4000-8000-000000000005'
where id = 'eb000000-0000-4000-8000-000000000002';
insert into public.cook_documents (cook_id, kind, object_path, status)
select 'eb000000-0000-4000-8000-000000000002', kind, 'leave-test/' || kind, 'approved'
from unnest(array['identity','address','police','photo']) kind;
insert into public.catalogue_meals (id, name, sort_order, is_active)
values ('breakfast', 'Breakfast', 1, true) on conflict (id) do nothing;
insert into public.catalogue_subcategories (id, meal_id, name, sort_order, is_active)
values ('eb000000-0000-4000-8000-000000000007', 'breakfast', 'Leave dishes', 1, true);
insert into public.catalogue_dishes (id, name, dietary_type, is_active)
values ('eb000000-0000-4000-8000-000000000008', 'Leave Dish', 'vegetarian', true);
insert into public.catalogue_meal_dishes (subcategory_id, dish_id, is_active)
values ('eb000000-0000-4000-8000-000000000007', 'eb000000-0000-4000-8000-000000000008', true);

select set_config('request.jwt.claim.sub','eb000000-0000-4000-8000-000000000002',true);
set local role authenticated;
select public.submit_cook_leave((now() at time zone 'Asia/Kolkata')::date + 5, '09:00', '10:00', false, 'Partial');
select is((select count(*)::int from public.cook_leave_requests), 1, 'cook can submit and view leave');
select throws_ok($$ select public.review_cook_leave(gen_random_uuid(), auth.uid(), 'approved', null) $$,
 '42501', null, 'cook cannot review leave');
select throws_ok($$ update public.cook_leave_requests set status = 'approved' $$,
 '42501', null, 'direct approval is denied');
select throws_ok($$ select public.submit_cook_leave((now() at time zone 'Asia/Kolkata')::date + 1, '10:00', '09:00', false, 'Invalid') $$,
 'P0001', 'Invalid leave request', 'invalid partial interval rejected');
select set_config('request.jwt.claim.sub','eb000000-0000-4000-8000-000000000004',true);
select is((select count(*)::int from public.cook_leave_requests), 0, 'other users cannot view leave');
select throws_ok($$ select public.submit_cook_leave((now() at time zone 'Asia/Kolkata')::date + 1, null, null, true, 'Other') $$,
 'P0001', 'Active cook profile required', 'non-cooks cannot submit leave');
select set_config('request.jwt.claim.sub','eb000000-0000-4000-8000-000000000001',true);
select is((select count(*)::int from public.find_available_cooks(
 'eb000000-0000-4000-8000-000000000006', null, 'one_time',
 (now() at time zone 'Asia/Kolkata')::date + 5, null, null, '09:00','10:00')), 1, 'pending leave does not block');
create temporary table existing_leave_booking as select public.create_one_time_booking_with_quote(
 'eb000000-0000-4000-8000-000000000009', 'eb000000-0000-4000-8000-000000000006',
 (now() at time zone 'Asia/Kolkata')::date + 5, '09:00', 'choose',
 'eb000000-0000-4000-8000-000000000002',
 array['eb000000-0000-4000-8000-000000000008']::uuid[], array[]::uuid[], 1::smallint, null, 119, 119) id;
reset role;
set local role service_role;
select throws_ok($$ select public.review_cook_leave((select id from public.cook_leave_requests where cook_id = 'eb000000-0000-4000-8000-000000000002' limit 1),
 'eb000000-0000-4000-8000-000000000002', 'approved', null) $$,
 'P0001', 'Leave request cannot be reviewed', 'self review denied');
select public.review_cook_leave(id, 'eb000000-0000-4000-8000-000000000003', 'approved', 'Reviewed')
from public.cook_leave_requests where cook_id = 'eb000000-0000-4000-8000-000000000002';
select is((select count(*)::int from public.admin_leave_conflicts()
  where leave_id in (select id from public.cook_leave_requests
    where cook_id = 'eb000000-0000-4000-8000-000000000002')), 1, 'existing confirmed conflict flagged');
reset role;
select is((select status from public.customer_bookings where id = (select id from existing_leave_booking)),
 'confirmed', 'existing confirmed booking preserved');
select is((select count(*)::int from public.cook_leave_audit where action = 'approved' and actor_id = 'eb000000-0000-4000-8000-000000000003'), 1, 'approval history records admin');
insert into public.cook_leave_requests (cook_id, leave_date, start_time, end_time, full_day, reason, status, reviewed_at, reviewed_by)
values ('eb000000-0000-4000-8000-000000000002', (now() at time zone 'Asia/Kolkata')::date + 8,
 '09:00', '10:00', false, 'Overlap test', 'approved', now(), 'eb000000-0000-4000-8000-000000000003');
select set_config('request.jwt.claim.sub','eb000000-0000-4000-8000-000000000001',true);
set local role authenticated;
select is((select count(*)::int from public.find_available_cooks(
 'eb000000-0000-4000-8000-000000000006', null, 'one_time',
 (now() at time zone 'Asia/Kolkata')::date + 8, null, null, '08:30','09:15')), 0, 'partial overlap blocks');
select is((select count(*)::int from public.find_available_cooks(
 'eb000000-0000-4000-8000-000000000006', null, 'one_time',
 (now() at time zone 'Asia/Kolkata')::date + 8, null, null, '09:15','09:45')), 0, 'inside leave blocks');
select is((select count(*)::int from public.find_available_cooks(
 'eb000000-0000-4000-8000-000000000006', null, 'one_time',
 (now() at time zone 'Asia/Kolkata')::date + 8, null, null, '10:00','11:00')), 1, 'adjacent booking is allowed');
select throws_ok($$ select public.create_one_time_booking_with_quote(
 'eb000000-0000-4000-8000-000000000010', 'eb000000-0000-4000-8000-000000000006',
 (now() at time zone 'Asia/Kolkata')::date + 8, '08:30', 'choose',
 'eb000000-0000-4000-8000-000000000002',
 array['eb000000-0000-4000-8000-000000000008']::uuid[], array[]::uuid[], 1::smallint, null, 119, 119) $$,
 'P0001', 'The selected cook is no longer available', 'transactional booking rejects partial overlap');
select set_config('request.jwt.claim.sub','eb000000-0000-4000-8000-000000000002',true);
select public.submit_cook_leave((now() at time zone 'Asia/Kolkata')::date + 6, null, null, true, 'Full day');
select public.submit_cook_leave((now() at time zone 'Asia/Kolkata')::date + 7, null, null, true, 'Rejected');
reset role;
set local role service_role;
select public.review_cook_leave(id, 'eb000000-0000-4000-8000-000000000003',
 case when reason = 'Full day' then 'approved' else 'rejected' end, null)
from public.cook_leave_requests where cook_id = 'eb000000-0000-4000-8000-000000000002' and status = 'pending';
reset role;
select set_config('request.jwt.claim.sub','eb000000-0000-4000-8000-000000000001',true);
set local role authenticated;
select is((select count(*)::int from public.find_available_cooks(
 'eb000000-0000-4000-8000-000000000006', null, 'one_time',
 (now() at time zone 'Asia/Kolkata')::date + 6, null, null, '08:00','09:00')), 0, 'approved full day blocks');
select is((select count(*)::int from public.find_available_cooks(
 'eb000000-0000-4000-8000-000000000006', null, 'one_time',
 (now() at time zone 'Asia/Kolkata')::date + 7, null, null, '08:00','09:00')), 1, 'rejected leave does not block');
reset role;
insert into public.cook_leave_requests (cook_id, leave_date, start_time, end_time, full_day, reason, status, reviewed_at, reviewed_by)
select 'eb000000-0000-4000-8000-000000000002', day::date, '00:00', '24:00', true, 'Recurring test',
 'approved', now(), 'eb000000-0000-4000-8000-000000000003'
from generate_series((now() at time zone 'Asia/Kolkata')::date + 9,
 (now() at time zone 'Asia/Kolkata')::date + 15, interval '1 day') day
where extract(isodow from day) = 1 limit 1;
set local role authenticated;
select is((select count(*)::int from public.find_available_cooks(
 'eb000000-0000-4000-8000-000000000006', null, 'recurring', null,
 (now() at time zone 'Asia/Kolkata')::date + 1, array[1,2,3,4,5]::smallint[], '08:00','09:00')), 0,
 'approved leave on a recurring occurrence blocks assignment');
reset role;
select ok(public.leave_matches_schedule('2027-02-28', 'recurring', null, '2027-01-31', null), 'monthly recurrence respects month end');
select ok(public.leave_matches_schedule('2027-01-04', 'recurring', null, '2027-01-01', array[1,2,3,4,5]::smallint[]), 'weekly recurrence checks local leave date');
select ok(not public.leave_matches_schedule('2027-01-03', 'recurring', null, '2027-01-01', array[1,2,3,4,5]::smallint[]), 'other weekdays do not conflict');
select is(((timestamptz '2027-01-01 20:00:00+00' at time zone 'Asia/Kolkata')::date)::text, '2027-01-02', 'India date crosses UTC midnight correctly');
select is((select count(*)::int from public.cook_leave_audit
 where action = 'rejected' and actor_id = 'eb000000-0000-4000-8000-000000000003'), 1, 'rejection is audited');
select * from finish();
rollback;
