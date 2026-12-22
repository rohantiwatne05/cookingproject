begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
set local timezone = 'Asia/Kolkata';
select plan(28);

insert into auth.users (id, email, raw_user_meta_data)
values
  (
    'f6000000-0000-4000-8000-000000000001',
    'visit-customer@example.test',
    '{"account_type":"customer","full_name":"Visit Test Customer"}'::jsonb
  ),
  (
    'f6000000-0000-4000-8000-000000000002',
    'visit-other-customer@example.test',
    '{"account_type":"customer","full_name":"Other Visit Customer"}'::jsonb
  ),
  (
    'f6000000-0000-4000-8000-000000000003',
    'visit-cook@example.test',
    '{}'::jsonb
  );

insert into public.customer_addresses (
  id,
  user_id,
  label,
  address_line_1,
  city,
  state,
  postal_code
)
values
  (
    'f6000000-0000-4000-8000-000000000004',
    'f6000000-0000-4000-8000-000000000001',
    'Home',
    '1 Visit Street',
    'Pune',
    'Maharashtra',
    '411001'
  ),
  (
    'f6000000-0000-4000-8000-000000000005',
    'f6000000-0000-4000-8000-000000000002',
    'Home',
    '2 Visit Street',
    'Pune',
    'Maharashtra',
    '411001'
  );

insert into public.cook_profiles (
  id,
  display_name,
  supported_cuisines,
  service_postal_codes,
  available_weekdays,
  available_from,
  available_to,
  is_active
)
values (
  'f6000000-0000-4000-8000-000000000003',
  'Visit Test Cook',
  array['North Indian'],
  array['411001'],
  array[1, 2, 3, 4, 5, 6, 7]::smallint[],
  '08:00',
  '20:00',
  true
);

insert into public.customer_bookings (
  id,
  customer_id,
  address_id,
  cook_id,
  cook_name,
  cuisine,
  schedule_type,
  service_date,
  subscription_start_date,
  weekdays,
  start_time,
  end_time,
  assignment_mode
)
values
  (
    'f6000000-0000-4000-8000-000000000006',
    'f6000000-0000-4000-8000-000000000001',
    'f6000000-0000-4000-8000-000000000004',
    'f6000000-0000-4000-8000-000000000003',
    'Visit Test Cook',
    null,
    'recurring',
    null,
    current_date,
    array[extract(isodow from current_date)::smallint],
    '00:00',
    '23:59',
    'auto'
  ),
  (
    'f6000000-0000-4000-8000-000000000007',
    'f6000000-0000-4000-8000-000000000002',
    'f6000000-0000-4000-8000-000000000005',
    'f6000000-0000-4000-8000-000000000003',
    'Visit Test Cook',
    null,
    'one_time',
    current_date + 14,
    null,
    null,
    '11:00',
    '12:30',
    'auto'
  );

select ok(
  not has_function_privilege(
    'anon',
    'public.ensure_customer_booking_visit(uuid,date)',
    'EXECUTE'
  ),
  'Anonymous users cannot request visit codes'
);
select ok(
  not has_function_privilege(
    'anon',
    'public.verify_cook_booking_visit_otp(uuid,date,text,text)',
    'EXECUTE'
  ),
  'Anonymous users cannot verify visit codes'
);

select set_config(
  'request.jwt.claim.sub',
  'f6000000-0000-4000-8000-000000000001',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"f6000000-0000-4000-8000-000000000001","role":"authenticated"}',
  true
);
set local role authenticated;

select ok(
  (
    select start_otp ~ '^[0-9]{6}$' and end_otp ~ '^[0-9]{6}$'
    from public.ensure_customer_booking_visit(
      'f6000000-0000-4000-8000-000000000006',
      current_date
    )
  ),
  'Customers receive separate six-digit start and finish codes'
);
select is(
  (
    select count(*)::integer
    from public.booking_visits
    where booking_id = 'f6000000-0000-4000-8000-000000000006'
  ),
  1,
  'Customers can read their own visit records'
);
select ok(
  not has_table_privilege(
    'authenticated',
    'public.booking_visit_codes',
    'SELECT'
  ),
  'Authenticated users cannot query stored OTP secrets directly'
);

reset role;
update public.booking_visit_codes
set start_otp = '111111',
    end_otp = '222222'
where visit_id = (
  select id
  from public.booking_visits
  where booking_id = 'f6000000-0000-4000-8000-000000000006'
);

select set_config(
  'request.jwt.claim.sub',
  'f6000000-0000-4000-8000-000000000003',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"f6000000-0000-4000-8000-000000000003","role":"authenticated"}',
  true
);
set local role authenticated;

select is(
  (
    select count(*)::integer
    from public.booking_visits
    where booking_id = 'f6000000-0000-4000-8000-000000000006'
  ),
  1,
  'Assigned cooks can read visit progress without seeing the OTP secrets'
);
select ok(
  not has_table_privilege(
    'authenticated',
    'public.booking_visit_codes',
    'SELECT'
  ),
  'Assigned cooks cannot query stored OTP secrets'
);
select is(
  public.verify_cook_booking_visit_otp(
    'f6000000-0000-4000-8000-000000000006',
    current_date,
    'start',
    '000000'
  ),
  'incorrect_code',
  'An invalid start code does not start the visit'
);
select is(
  (
    select start_code_attempts
    from public.booking_visits
    where booking_id = 'f6000000-0000-4000-8000-000000000006'
  ),
  1::smallint,
  'An invalid start code increments the attempt counter'
);
select is(
  public.verify_cook_booking_visit_otp(
    'f6000000-0000-4000-8000-000000000006',
    current_date,
    'end',
    '222222'
  ),
  'start_required',
  'The finish code cannot complete a visit before its start code'
);

reset role;
update public.booking_visits
set start_code_attempts = 5
where booking_id = 'f6000000-0000-4000-8000-000000000006';
select set_config(
  'request.jwt.claim.sub',
  'f6000000-0000-4000-8000-000000000003',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"f6000000-0000-4000-8000-000000000003","role":"authenticated"}',
  true
);
set local role authenticated;
select is(
  public.verify_cook_booking_visit_otp(
    'f6000000-0000-4000-8000-000000000006',
    current_date,
    'start',
    '111111'
  ),
  'too_many_attempts',
  'The cook cannot keep guessing after five invalid codes'
);

reset role;
select set_config(
  'request.jwt.claim.sub',
  'f6000000-0000-4000-8000-000000000001',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"f6000000-0000-4000-8000-000000000001","role":"authenticated"}',
  true
);
set local role authenticated;
select count(*)::integer
from public.ensure_customer_booking_visit(
  'f6000000-0000-4000-8000-000000000006',
  current_date
);
select is(
  (
    select start_code_attempts
    from public.booking_visits
    where booking_id = 'f6000000-0000-4000-8000-000000000006'
  ),
  0::smallint,
  'The customer can refresh codes after the attempt limit'
);

reset role;
update public.booking_visit_codes
set start_otp = '111111',
    end_otp = '222222'
where visit_id = (
  select id
  from public.booking_visits
  where booking_id = 'f6000000-0000-4000-8000-000000000006'
);
select set_config(
  'request.jwt.claim.sub',
  'f6000000-0000-4000-8000-000000000003',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"f6000000-0000-4000-8000-000000000003","role":"authenticated"}',
  true
);
set local role authenticated;
select is(
  public.verify_cook_booking_visit_otp(
    'f6000000-0000-4000-8000-000000000006',
    current_date,
    'start',
    '111111'
  ),
  'start_verified',
  'The assigned cook can verify the start code'
);
select is(
  public.verify_cook_booking_visit_otp(
    'f6000000-0000-4000-8000-000000000006',
    current_date,
    'end',
    '222222'
  ),
  'visit_completed',
  'The assigned cook can verify the finish code'
);

reset role;
select is(
  (
    select started_at is not null and completed_at is not null
      and start_code_attempts = 0
      and end_code_attempts = 0
    from public.booking_visits
    where booking_id = 'f6000000-0000-4000-8000-000000000006'
  ),
  true,
  'Verification timestamps persist and attempt counters reset after a refresh'
);
select is(
  (
    select count(*)::integer
    from public.booking_visit_codes
    where visit_id = (
      select id
      from public.booking_visits
      where booking_id = 'f6000000-0000-4000-8000-000000000006'
    )
  ),
  0,
  'OTP secrets are removed after the visit is completed'
);
select is(
  (
    select status
    from public.customer_bookings
    where id = 'f6000000-0000-4000-8000-000000000006'
  ),
  'confirmed',
  'Completing one visit does not close the recurring booking series'
);

select set_config(
  'request.jwt.claim.sub',
  'f6000000-0000-4000-8000-000000000002',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"f6000000-0000-4000-8000-000000000002","role":"authenticated"}',
  true
);
set local role authenticated;
select throws_ok(
  $$
    select * from public.ensure_customer_booking_visit(
      'f6000000-0000-4000-8000-000000000006',
      current_date
    )
  $$,
  'P0001',
  'Booking not found or unavailable',
  'A different customer cannot retrieve this booking’s codes'
);

reset role;
select set_config(
  'request.jwt.claim.sub',
  'f6000000-0000-4000-8000-000000000001',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"f6000000-0000-4000-8000-000000000001","role":"authenticated"}',
  true
);
set local role authenticated;
select ok(
  (
    select visit_id is not null
    from public.ensure_customer_booking_visit(
      'f6000000-0000-4000-8000-000000000006',
      current_date + 21
    )
  ),
  'A later weekly occurrence gets its own visit record'
);

reset role;
update public.customer_bookings
set status = 'cancelled'
where id = 'f6000000-0000-4000-8000-000000000006';
select set_config(
  'request.jwt.claim.sub',
  'f6000000-0000-4000-8000-000000000003',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"f6000000-0000-4000-8000-000000000003","role":"authenticated"}',
  true
);
set local role authenticated;
select is(
  (
    select count(*)::integer
    from public.customer_bookings
    where id = 'f6000000-0000-4000-8000-000000000006'
  ),
  1,
  'The cook can retain access to a cancelled series with completed visits'
);

reset role;
insert into public.customer_bookings (
  id, customer_id, address_id, cook_id, cook_name, cuisine,
  schedule_type, service_date, start_time, end_time, assignment_mode
)
values (
  'f6000000-0000-4000-8000-000000000008',
  'f6000000-0000-4000-8000-000000000001',
  'f6000000-0000-4000-8000-000000000004',
  'f6000000-0000-4000-8000-000000000003',
  'Visit Test Cook', null, 'one_time', current_date - 1,
  '09:00', '10:30', 'auto'
);
insert into public.booking_visits (id, booking_id, service_date, started_at)
values (
  'f6000000-0000-4000-8000-000000000009',
  'f6000000-0000-4000-8000-000000000008',
  current_date - 1,
  now() - interval '1 day'
);
insert into public.booking_visit_codes (visit_id, start_otp, end_otp)
values ('f6000000-0000-4000-8000-000000000009', null, '345678');
insert into public.booking_visits (id, booking_id, service_date)
values (
  'f6000000-0000-4000-8000-000000000010',
  'f6000000-0000-4000-8000-000000000008',
  current_date - 2
);

select ok(
  not has_function_privilege(
    'anon', 'public.get_started_visit_finish_code(uuid)', 'EXECUTE'
  ),
  'Anonymous users cannot retrieve a late finish code'
);
select set_config(
  'request.jwt.claim.sub',
  'f6000000-0000-4000-8000-000000000002',
  true
);
set local role authenticated;
select throws_ok(
  $$select public.get_started_visit_finish_code('f6000000-0000-4000-8000-000000000009')$$,
  'P0001', 'Started visit not found or unavailable',
  'Another customer cannot retrieve the late finish code'
);

reset role;
select set_config(
  'request.jwt.claim.sub',
  'f6000000-0000-4000-8000-000000000003',
  true
);
set local role authenticated;
select throws_ok(
  $$select public.get_started_visit_finish_code('f6000000-0000-4000-8000-000000000009')$$,
  'P0001', 'Started visit not found or unavailable',
  'The assigned cook cannot retrieve the customer finish code'
);

reset role;
select set_config(
  'request.jwt.claim.sub',
  'f6000000-0000-4000-8000-000000000001',
  true
);
set local role authenticated;
select is(
  public.get_started_visit_finish_code('f6000000-0000-4000-8000-000000000009'),
  '345678',
  'The customer can retrieve the same finish code after the service date'
);
select throws_ok(
  $$select public.get_started_visit_finish_code('f6000000-0000-4000-8000-000000000010')$$,
  'P0001', 'Started visit not found or unavailable',
  'The late finish code function rejects unstarted visits'
);

reset role;
update public.booking_visits set end_code_attempts = 5
where id = 'f6000000-0000-4000-8000-000000000009';
set local role authenticated;
create temporary table late_finish_code as
select public.get_started_visit_finish_code(
  'f6000000-0000-4000-8000-000000000009'
) as code;
select ok(
  (select code ~ '^[0-9]{6}$' from late_finish_code)
    and (select end_code_attempts = 0 from public.booking_visits
         where id = 'f6000000-0000-4000-8000-000000000009'),
  'The customer can refresh a locked finish code after the service date'
);
reset role;
select set_config(
  'request.jwt.claim.sub',
  'f6000000-0000-4000-8000-000000000003',
  true
);
set local role authenticated;
select is(
  public.verify_cook_booking_visit_otp(
    'f6000000-0000-4000-8000-000000000008',
    current_date - 1, 'end', (select code from late_finish_code)
  ),
  'visit_completed',
  'The assigned cook can finish a started visit after the service date'
);
reset role;
select set_config(
  'request.jwt.claim.sub',
  'f6000000-0000-4000-8000-000000000001',
  true
);
set local role authenticated;
select throws_ok(
  $$select public.get_started_visit_finish_code('f6000000-0000-4000-8000-000000000009')$$,
  'P0001', 'Started visit not found or unavailable',
  'Completed visits no longer expose a finish code'
);

select * from finish();
rollback;
