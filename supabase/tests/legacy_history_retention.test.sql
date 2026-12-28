begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

insert into auth.users (id, email, raw_user_meta_data)
values ('b3000000-0000-4000-8000-000000000001', 'retention-customer@example.test',
  '{"account_type":"customer","full_name":"Retention Test"}');
insert into public.cook_profiles
  (id, display_name, supported_cuisines, service_postal_codes, available_weekdays,
   available_from, available_to, is_active)
values ('b3000000-0000-4000-8000-000000000002', 'Retention Cook', array['North Indian'],
  array['411001'], array[1,2,3,4,5,6,7]::smallint[], '08:00', '20:00', true);
insert into public.customer_addresses
  (id, user_id, label, address_line_1, city, state, postal_code)
values ('b3000000-0000-4000-8000-000000000003', 'b3000000-0000-4000-8000-000000000001',
  'Home', 'Test street', 'Pune', 'Maharashtra', '411001');
insert into public.customer_bookings
  (id, customer_id, address_id, cook_id, cook_name, party_size, schedule_type,
   subscription_start_date, weekdays, start_time, end_time, assignment_mode)
values ('b3000000-0000-4000-8000-000000000004', 'b3000000-0000-4000-8000-000000000001',
  'b3000000-0000-4000-8000-000000000003', 'b3000000-0000-4000-8000-000000000002',
  'Retention Cook', 2, 'recurring', current_date - 30,
  array[1,2,3,4,5,6,7]::smallint[], '09:00', '10:00', 'choose');
insert into public.booking_visits (id, booking_id, service_date)
values ('b3000000-0000-4000-8000-000000000005',
  'b3000000-0000-4000-8000-000000000004', current_date + 2);
insert into public.booking_occurrences (id, booking_id, service_date, start_time, end_time)
values ('b3000000-0000-4000-8000-000000000006',
  'b3000000-0000-4000-8000-000000000004', current_date + 2, '09:00', '10:00');

select throws_ok($$ delete from public.booking_visits
  where id='b3000000-0000-4000-8000-000000000005' $$,
  'P0001', 'Individual visits exist for this booking; legacy history must be retained',
  'ambiguous legacy history cannot be deleted');
select set_config('request.jwt.claim.sub','b3000000-0000-4000-8000-000000000001',true);
select throws_ok($$ update public.customer_bookings set status='cancelled'
  where id='b3000000-0000-4000-8000-000000000004' $$,
  'P0001', 'Individual visits exist for this booking; legacy history must be retained',
  'parent cancellation rolls back rather than deleting legacy history');
select is((select status from public.customer_bookings
  where id='b3000000-0000-4000-8000-000000000004'), 'confirmed',
  'parent cancellation rolled back');
select is((select status from public.booking_occurrences
  where id='b3000000-0000-4000-8000-000000000006'), 'planned',
  'occurrence cancellation rolled back with the parent');
select is((select count(*)::integer from public.booking_visits
  where id='b3000000-0000-4000-8000-000000000005'), 1,
  'historical visit remains available');

select * from finish();
rollback;
