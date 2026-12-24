begin;

select plan(5);

set local role service_role;

select lives_ok(
  $$ select user_id, full_name from public.customer_profiles limit 1 $$,
  'service role can read customer profiles'
);
select lives_ok(
  $$ select id, postal_code from public.customer_addresses limit 1 $$,
  'service role can read customer addresses'
);
select lives_ok(
  $$ select id, customer_id from public.customer_bookings limit 1 $$,
  'service role can read customer bookings'
);
select lives_ok(
  $$ select id, display_name from public.cook_profiles limit 1 $$,
  'service role can read cook profiles'
);
select lives_ok(
  $$ select id, name from public.service_areas limit 1 $$,
  'service role can read service areas'
);

select * from finish();
rollback;
