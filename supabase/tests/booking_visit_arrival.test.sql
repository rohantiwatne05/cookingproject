begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
set local timezone = 'Asia/Kolkata';
select plan(18);

insert into auth.users (id, email, raw_user_meta_data)
values
  ('f7000000-0000-4000-8000-000000000001', 'arrival-customer@example.test', '{"account_type":"customer","full_name":"Arrival Customer"}'),
  ('f7000000-0000-4000-8000-000000000002', 'arrival-cook@example.test', '{}'),
  ('f7000000-0000-4000-8000-000000000003', 'arrival-other-cook@example.test', '{}');

insert into public.customer_addresses
  (id, user_id, label, address_line_1, city, state, postal_code)
values
  ('f7000000-0000-4000-8000-000000000004',
   'f7000000-0000-4000-8000-000000000001',
   'Home', '1 Arrival Street', 'Pune', 'Maharashtra', '411001');

insert into public.cook_profiles
  (id, display_name, supported_cuisines, service_postal_codes,
   available_weekdays, available_from, available_to, is_active)
values
  ('f7000000-0000-4000-8000-000000000002', 'Arrival Cook',
   array['North Indian'], array['411001'], array[1,2,3,4,5,6,7]::smallint[],
   '00:00', '23:59', true),
  ('f7000000-0000-4000-8000-000000000003', 'Other Cook',
   array['North Indian'], array['411001'], array[1,2,3,4,5,6,7]::smallint[],
   '00:00', '23:59', true);

insert into public.customer_bookings
  (id, customer_id, address_id, cook_id, cook_name, cuisine,
   schedule_type, service_date, start_time, end_time, assignment_mode)
values
  ('f7000000-0000-4000-8000-000000000005',
   'f7000000-0000-4000-8000-000000000001',
   'f7000000-0000-4000-8000-000000000004',
   'f7000000-0000-4000-8000-000000000002',
   'Arrival Cook', null, 'one_time', current_date, '00:00', '23:59', 'auto'),
  ('f7000000-0000-4000-8000-000000000006',
   'f7000000-0000-4000-8000-000000000001',
   'f7000000-0000-4000-8000-000000000004',
   'f7000000-0000-4000-8000-000000000002',
   'Arrival Cook', null, 'one_time', current_date + 1, '00:00', '23:59', 'auto'),
  ('f7000000-0000-4000-8000-000000000007',
   'f7000000-0000-4000-8000-000000000001',
   'f7000000-0000-4000-8000-000000000004',
   'f7000000-0000-4000-8000-000000000002',
   'Arrival Cook', null, 'one_time', current_date, '00:00', '00:00:01', 'auto');

select ok(
  not has_function_privilege('anon', 'public.mark_cook_booking_visit_arrived(uuid,date)', 'execute'),
  'anonymous callers cannot mark arrival'
);

select set_config('request.jwt.claim.sub', 'f7000000-0000-4000-8000-000000000003', true);
set local role authenticated;
select throws_ok(
  $$select public.mark_cook_booking_visit_arrived('f7000000-0000-4000-8000-000000000005', current_date)$$,
  'P0001', 'Booking not found or unavailable', 'another cook cannot mark arrival'
);
reset role;

select set_config('request.jwt.claim.sub', 'f7000000-0000-4000-8000-000000000001', true);
set local role authenticated;
select throws_ok(
  $$select public.mark_cook_booking_visit_arrived('f7000000-0000-4000-8000-000000000005', current_date)$$,
  'P0001', 'Booking not found or unavailable', 'the customer cannot mark cook arrival'
);
reset role;

select set_config('request.jwt.claim.sub', 'f7000000-0000-4000-8000-000000000002', true);
set local role authenticated;
select is(
  public.mark_cook_booking_visit_arrived('f7000000-0000-4000-8000-000000000005', current_date + 1),
  'visit_not_today', 'a future date cannot be marked arrived'
);
select is(
  public.mark_cook_booking_visit_arrived('f7000000-0000-4000-8000-000000000006', current_date),
  'visit_not_scheduled', 'an unscheduled date cannot be marked arrived'
);
select is(
  public.mark_cook_booking_visit_arrived('f7000000-0000-4000-8000-000000000005', current_date),
  'arrived', 'the assigned cook can mark arrival before codes are prepared'
);
select ok(
  (select arrived_at is not null from public.booking_visits where booking_id = 'f7000000-0000-4000-8000-000000000005'),
  'the arrival timestamp is recorded'
);
with updated as (
  update public.booking_visits set arrived_at = null
  where booking_id = 'f7000000-0000-4000-8000-000000000005'
  returning id
)
select is((select count(*) from updated), 0::bigint,
  'an assigned cook cannot directly alter visit progress');
reset role;
update public.booking_visits
set arrived_at = '2020-01-01 00:00:00+00'
where booking_id = 'f7000000-0000-4000-8000-000000000005';
set local role authenticated;
select is(
  public.mark_cook_booking_visit_arrived('f7000000-0000-4000-8000-000000000005', current_date),
  'arrived', 'a retry is accepted'
);
select is(
  (select arrived_at from public.booking_visits where booking_id = 'f7000000-0000-4000-8000-000000000005'),
  '2020-01-01 00:00:00+00'::timestamptz, 'a retry preserves the original timestamp'
);
reset role;
select set_config('request.jwt.claim.sub', 'f7000000-0000-4000-8000-000000000001', true);
set local role authenticated;
select lives_ok(
  $$select public.ensure_customer_booking_visit('f7000000-0000-4000-8000-000000000005', current_date)$$,
  'the customer can prepare visit codes after arrival'
);
select is(
  (select count(*) from public.booking_visits where booking_id = 'f7000000-0000-4000-8000-000000000005'),
  1::bigint, 'arrival and code preparation share one visit'
);
select is(
  (select status from public.customer_bookings where id = 'f7000000-0000-4000-8000-000000000005'),
  'confirmed', 'arrival does not change the booking status'
);
reset role;
update public.booking_visits
set started_at = now(), completed_at = now()
where booking_id = 'f7000000-0000-4000-8000-000000000005';
select set_config('request.jwt.claim.sub', 'f7000000-0000-4000-8000-000000000002', true);
set local role authenticated;
select is(
  public.mark_cook_booking_visit_arrived('f7000000-0000-4000-8000-000000000005', current_date),
  'visit_completed', 'completed visits cannot be marked arrived'
);
select is(
  public.mark_cook_booking_visit_arrived('f7000000-0000-4000-8000-000000000007', current_date),
  'visit_window_passed', 'arrival cannot create a visit after its scheduled end'
) where localtime >= time '00:00:01';
select skip('Visit end has not passed yet') where localtime < time '00:00:01';
reset role;

insert into public.booking_visits (booking_id, service_date, arrived_at)
values ('f7000000-0000-4000-8000-000000000007', current_date, now());
select set_config('request.jwt.claim.sub', 'f7000000-0000-4000-8000-000000000001', true);
set local role authenticated;
select throws_ok(
  $$select public.ensure_customer_booking_visit('f7000000-0000-4000-8000-000000000007', current_date)$$,
  'P0001', 'Codes can only be prepared before the visit ends',
  'an arrival-only visit does not allow late code creation'
) where localtime >= time '00:00:01';
select skip('Visit end has not passed yet') where localtime < time '00:00:01';
reset role;

update public.cook_profiles set is_active = false
where id = 'f7000000-0000-4000-8000-000000000002';
select set_config('request.jwt.claim.sub', 'f7000000-0000-4000-8000-000000000002', true);
set local role authenticated;
select throws_ok(
  $$select public.mark_cook_booking_visit_arrived('f7000000-0000-4000-8000-000000000005', current_date)$$,
  'P0001', 'Booking not found or unavailable', 'inactive cooks cannot mark arrival'
);
reset role;
update public.cook_profiles set is_active = true
where id = 'f7000000-0000-4000-8000-000000000002';
update public.customer_bookings set status = 'cancelled'
where id = 'f7000000-0000-4000-8000-000000000005';
set local role authenticated;
select throws_ok(
  $$select public.mark_cook_booking_visit_arrived('f7000000-0000-4000-8000-000000000005', current_date)$$,
  'P0001', 'Booking not found or unavailable', 'cancelled bookings cannot be marked arrived'
);

select * from finish();
rollback;
