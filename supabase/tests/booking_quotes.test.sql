begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

insert into auth.users (id, email, raw_user_meta_data) values
 ('a1000000-0000-4000-8000-000000000001', 'quote-customer@example.test', '{"account_type":"customer","full_name":"Quote Test"}'),
 ('a1000000-0000-4000-8000-000000000002', 'quote-cook@example.test', '{}'),
 ('a1000000-0000-4000-8000-000000000003', 'quote-other@example.test', '{"account_type":"customer","full_name":"Other Customer"}');
insert into public.service_areas (id, name, city, state, postal_codes, is_active)
values ('a1000000-0000-4000-8000-000000000004', 'Quote Test', 'Pune', 'Maharashtra', array['454549'], true);
insert into public.customer_addresses (id, user_id, label, address_line_1, city, state, postal_code, service_area_id)
values ('a1000000-0000-4000-8000-000000000005', 'a1000000-0000-4000-8000-000000000001',
  'Home', '1 Test Street', 'Pune', 'Maharashtra', '454549', 'a1000000-0000-4000-8000-000000000004');
insert into public.cook_profiles (
  id, display_name, supported_cuisines, can_cook_non_veg, service_postal_codes,
  available_weekdays, available_from, available_to, evening_available_from, evening_available_to, is_active
) values (
  'a1000000-0000-4000-8000-000000000002', 'Quote Cook', array['North Indian'],
  true, array['454549'], array[1,2,3,4,5,6,7]::smallint[], '08:00', '12:00', '16:00', '20:00', true
);
insert into public.cook_profiles (display_name, supported_cuisines, can_cook_non_veg,
  service_postal_codes, available_weekdays, available_from, available_to, is_active)
select 'Quote Helper ' || n, array['North Indian'], n <= 2, array['454549'],
  array[1,2,3,4,5,6,7]::smallint[], '08:00', '18:00', true from generate_series(1,10) n;
insert into public.cook_service_areas (cook_id, service_area_id)
values ('a1000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000004');
update public.cook_profiles set primary_service_area_id = 'a1000000-0000-4000-8000-000000000004'
where id = 'a1000000-0000-4000-8000-000000000002';
insert into public.cook_documents (cook_id, kind, object_path, status)
select 'a1000000-0000-4000-8000-000000000002', kind, 'quote/' || kind, 'approved'
from unnest(array['identity','address','police','photo']) kind;
insert into public.catalogue_meals (id, name, sort_order, is_active)
values ('breakfast', 'Breakfast', 1, true);
insert into public.catalogue_subcategories (id, meal_id, name, sort_order, is_active)
values ('a1000000-0000-4000-8000-000000000006', 'breakfast', 'Quote dishes', 1, true);
insert into public.catalogue_dishes (id, name, dietary_type, is_active)
values ('a1000000-0000-4000-8000-000000000007', 'Quote Dish', 'vegetarian', true),
       ('a1000000-0000-4000-8000-000000000008', 'Inactive Quote Dish', 'vegetarian', false);
insert into public.catalogue_meal_dishes (subcategory_id, dish_id, is_active)
values ('a1000000-0000-4000-8000-000000000006', 'a1000000-0000-4000-8000-000000000007', true),
       ('a1000000-0000-4000-8000-000000000006', 'a1000000-0000-4000-8000-000000000008', true);

-- Authorization and invariant tests
select ok(not has_table_privilege('authenticated', 'public.customer_bookings', 'insert'),
  'customers cannot insert bookings directly');
select ok(not has_table_privilege('service_role', 'public.booking_quotes', 'insert'),
  'service role cannot insert quotes directly');
select ok(not has_table_privilege('service_role', 'public.booking_quotes', 'truncate'),
  'service role cannot bypass quote immutability with truncate');
select ok(not has_table_privilege('authenticated', 'public.customer_bookings', 'truncate'),
  'customers cannot truncate bookings');
select ok(not has_function_privilege('authenticated',
  'public.create_customer_booking_with_duration(uuid,text,date,date,smallint[],time,text,uuid,uuid[],uuid[],smallint,smallint)', 'execute'),
  'duration-based legacy entry point is not externally executable');
select ok(not has_function_privilege('authenticated',
  'public.create_customer_booking_with_subscription_start(uuid,text,text,date,date,smallint[],time,time,text,uuid)', 'execute'),
  'internal allocation function is not externally executable');
select ok(not has_function_privilege('authenticated',
  'public.create_customer_booking(uuid,text,text,date,smallint[],time,time,text,uuid)', 'execute'),
  'original booking RPC is not externally executable');
select ok(not has_function_privilege('authenticated',
  'public.create_customer_booking_with_menu(uuid,text,text,date,smallint[],time,time,text,uuid,uuid[],uuid[])', 'execute'),
  'old menu RPC is not externally executable');
select ok(not has_function_privilege('authenticated',
  'public.create_customer_booking_with_menu_and_party_size(uuid,text,date,date,smallint[],time,text,uuid,uuid[],uuid[],smallint)', 'execute'),
  'subscription-aware legacy menu RPC is not externally executable');
select ok(not has_function_privilege('authenticated',
  'public.create_customer_booking_with_menu_and_party_size(uuid,text,date,smallint[],time,text,uuid,uuid[],uuid[],smallint)', 'execute'),
  'legacy menu overload is not externally executable');
select ok(not exists (
  select 1 from pg_proc as procedure join pg_namespace as namespace on namespace.oid = procedure.pronamespace
  where namespace.nspname = 'public'
    and procedure.proname in ('create_customer_booking', 'create_customer_booking_with_menu',
      'create_customer_booking_with_menu_and_party_size',
      'create_customer_booking_with_subscription_start', 'create_customer_booking_with_duration')
    and has_function_privilege('service_role', procedure.oid, 'execute')
), 'service role cannot execute any legacy booking creation RPC');
select ok(has_function_privilege('authenticated',
  'public.create_recurring_booking_with_duration(uuid,date,date,smallint[],time,text,uuid,uuid[],uuid[],smallint,smallint)', 'execute'),
  'the recurring-only wrapper is available to authenticated customers');
select throws_ok($test$
  do $body$ begin
    insert into public.customer_bookings (
      customer_id, address_id, cook_id, cook_name, cuisine, schedule_type,
      service_date, start_time, end_time, assignment_mode
    ) values (
      'a1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000005',
      'a1000000-0000-4000-8000-000000000002', 'Quote Cook', null, 'one_time',
      (now() at time zone 'Asia/Kolkata')::date + 20, '09:00', '10:00', 'choose'
    );
    set constraints one_time_booking_requires_quote immediate;
  end $body$
$test$, 'P0001', 'One-time bookings require a confirmed quote',
  'the deferred invariant rejects a direct unquoted one-time insert');

alter table public.customer_bookings disable trigger one_time_booking_requires_quote;
insert into public.customer_bookings (
  id, customer_id, address_id, cook_id, cook_name, cuisine, schedule_type,
  service_date, start_time, end_time, assignment_mode
) values (
  'a1000000-0000-4000-8000-000000000009',
  'a1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000005',
  'a1000000-0000-4000-8000-000000000002', 'Quote Cook', null, 'one_time',
  (now() at time zone 'Asia/Kolkata')::date - 10, '09:00', '10:00', 'choose'
);
alter table public.customer_bookings enable trigger one_time_booking_requires_quote;
update public.customer_bookings set status = 'cancelled'
  where id = 'a1000000-0000-4000-8000-000000000009';
select lives_ok('set constraints one_time_booking_requires_quote immediate',
  'existing unquoted one-time bookings can still be updated');
set constraints one_time_booking_requires_quote deferred;
select is((select count(*)::integer from public.booking_quotes
  where booking_id = 'a1000000-0000-4000-8000-000000000009'), 0,
  'no quote is fabricated for an existing booking');

select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000001',true);
set local role authenticated;
select is((select total from public.calculate_booking_quote('one_time', 60)), 119, 'one-time uses configured base');
select is((select total from public.calculate_booking_quote('one_time', 90)), 179, 'duration uses INR rounding');
select throws_ok($$ select * from public.calculate_booking_quote('monthly_once', 60) $$,
  'P0001', 'Invalid quote frequency or duration', 'legacy once-daily calculation is disabled');
select throws_ok($$ select * from public.calculate_booking_quote('monthly_twice', 60) $$,
  'P0001', 'Invalid quote frequency or duration', 'legacy twice-daily calculation is disabled');
select throws_ok($$ select public.create_one_time_booking_with_quote(
  'a1000000-0000-4000-8000-000000000010', 'a1000000-0000-4000-8000-000000000005',
  (now() at time zone 'Asia/Kolkata')::date + 10, '09:00', 'choose',
  'a1000000-0000-4000-8000-000000000002', array[]::uuid[], array[]::uuid[], 1::smallint, null, 119, 119) $$,
  'P0001', 'Choose at least one dish', 'empty dish list rejected');
select throws_ok($$ select public.create_one_time_booking_with_quote(
  'a1000000-0000-4000-8000-000000000011', 'a1000000-0000-4000-8000-000000000005',
  (now() at time zone 'Asia/Kolkata')::date + 10, '09:00', 'choose',
  'a1000000-0000-4000-8000-000000000002', array['a1000000-0000-4000-8000-000000000007']::uuid[],
  array[]::uuid[], 1::smallint, null, 119, 1) $$,
  'P0001', 'Service price changed; review the new quote', 'client amount cannot override server price');
select throws_ok($$ select public.create_one_time_booking_with_quote(
  'a1000000-0000-4000-8000-000000000012', 'a1000000-0000-4000-8000-000000000005',
  (now() at time zone 'Asia/Kolkata')::date + 10, '09:00', 'choose',
  'a1000000-0000-4000-8000-000000000002', array['a1000000-0000-4000-8000-000000000008']::uuid[],
  array[]::uuid[], 1::smallint, null, 119, 119) $$,
  'P0001', 'Some selected menu items are no longer available', 'inactive dish rejected');
select throws_ok($$ select public.create_one_time_booking_with_quote(
  'a1000000-0000-4000-8000-000000000014', 'a1000000-0000-4000-8000-000000000005',
  (now() at time zone 'Asia/Kolkata')::date + 10, '09:00', 'choose',
  'a1000000-0000-4000-8000-000000000002',
  array['a1000000-0000-4000-8000-000000000007','a1000000-0000-4000-8000-000000000007']::uuid[],
  array[]::uuid[], 1::smallint, null, 119, 119) $$,
  'P0001', 'Menu selections cannot contain duplicates', 'duplicate dish quantities are rejected');
select throws_ok($$ select public.create_customer_booking_with_duration(
  'a1000000-0000-4000-8000-000000000005', 'one_time',
  (now() at time zone 'Asia/Kolkata')::date + 10, null, null, '09:00', 'choose',
  'a1000000-0000-4000-8000-000000000002', array[]::uuid[], array[]::uuid[],
  1::smallint, null) $$,
  '42501', 'permission denied for function create_customer_booking_with_duration',
  'legacy RPC cannot create an unquoted booking');

create temporary table quote_test_result (id uuid);
insert into quote_test_result values (public.create_one_time_booking_with_quote(
  'a1000000-0000-4000-8000-000000000013', 'a1000000-0000-4000-8000-000000000005',
  (now() at time zone 'Asia/Kolkata')::date + 10, '09:00', 'choose',
  'a1000000-0000-4000-8000-000000000002', array['a1000000-0000-4000-8000-000000000007']::uuid[],
  array[]::uuid[], 1::smallint, null, 119, 119));
select is(public.create_one_time_booking_with_quote(
  'a1000000-0000-4000-8000-000000000013', 'a1000000-0000-4000-8000-000000000005',
  (now() at time zone 'Asia/Kolkata')::date + 10, '09:00', 'choose',
  'a1000000-0000-4000-8000-000000000002', array['a1000000-0000-4000-8000-000000000007']::uuid[],
  array[]::uuid[], 1::smallint, null, 119, 119), (select id from quote_test_result),
  'same request returns the original booking');
select is((select count(*)::integer from public.booking_quotes), 1, 'retry creates one quote');
select is((select (selected_items->0->>'quantity')::integer from public.booking_quotes), 1, 'selected dish quantity is snapshotted');
select lives_ok('set constraints one_time_booking_requires_quote immediate',
  'a valid quoted booking satisfies the deferred invariant');
set constraints one_time_booking_requires_quote deferred;
create temporary table recurring_test_result as
select public.create_recurring_booking_with_duration(
  'a1000000-0000-4000-8000-000000000005', null,
  (now() at time zone 'Asia/Kolkata')::date + 40,
  array[1,2,3,4,5]::smallint[], '09:00', 'choose',
  'a1000000-0000-4000-8000-000000000002',
  array['a1000000-0000-4000-8000-000000000007']::uuid[],
  array[]::uuid[], 1::smallint, null) as id;
select is((select schedule_type from public.customer_bookings
  where id = (select id from recurring_test_result)), 'recurring',
  'the recurring-only wrapper preserves recurring booking creation');
select throws_ok($$ select public.create_one_time_booking_with_quote(
  'a1000000-0000-4000-8000-000000000013', 'a1000000-0000-4000-8000-000000000005',
  (now() at time zone 'Asia/Kolkata')::date + 11, '09:00', 'choose',
  'a1000000-0000-4000-8000-000000000002', array['a1000000-0000-4000-8000-000000000007']::uuid[],
  array[]::uuid[], 1::smallint, null, 119, 119) $$,
  'P0001', 'Booking request ID was already used for different details', 'request IDs cannot be reused for different bookings');
reset role;
update public.platform_settings set numeric_value = 200 where key = 'service_price_one_time_60_minutes';
select is((select total from public.booking_quotes), 119, 'price change leaves confirmed quote unchanged');
select throws_ok($$ update public.booking_quotes set total = 200 $$,
  'P0001', 'Confirmed booking quotes are immutable', 'confirmed quotes cannot be updated');
select throws_ok($$ delete from public.booking_quotes $$,
  'P0001', 'Confirmed booking quotes are immutable', 'confirmed quotes cannot be deleted');
delete from public.platform_settings where key = 'service_price_one_time_60_minutes';
set local role authenticated;
select throws_ok($$ select public.calculate_booking_quote('one_time', 60) $$,
  'P0001', 'Service price is not configured', 'missing price rejected');
select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000003',true);
select is((select count(*)::integer from public.booking_quotes), 0, 'another customer cannot see the quote');
reset role;
select * from finish();
rollback;
