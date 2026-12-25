begin;

select plan(25);

select ok(
  not has_function_privilege('anon', 'public.request_rise_duration_review(uuid,date,text,integer,uuid[])', 'execute'),
  'anonymous users cannot request a duration review'
);
select ok(
  has_function_privilege('authenticated', 'public.request_rise_duration_review(uuid,date,text,integer,uuid[])', 'execute'),
  'authenticated users can request a duration review'
);
select ok(
  not has_function_privilege('authenticated', 'public.decide_rise_duration_review(uuid,uuid,text,integer,text)', 'execute'),
  'customers cannot decide a duration review'
);
select ok(
  has_function_privilege('service_role', 'public.decide_rise_duration_review(uuid,uuid,text,integer,text)', 'execute'),
  'the trusted service role can decide a duration review'
);
select ok(
  not has_table_privilege('authenticated', 'public.rise_duration_reviews', 'insert'),
  'customers cannot insert unvalidated review requests'
);
select ok(
  not has_table_privilege('service_role', 'public.rise_duration_reviews', 'update'),
  'review decisions must use the controlled database function'
);

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values
  ('f1110000-0000-4000-8000-000000000001', 'rise-review-customer-one@example.test', now(), '{"account_type":"customer","full_name":"RISE Review One"}'),
  ('f1110000-0000-4000-8000-000000000002', 'rise-review-customer-two@example.test', now(), '{"account_type":"customer","full_name":"RISE Review Two"}'),
  ('f1110000-0000-4000-8000-000000000003', 'rise-review-admin@example.test', now(), '{}');

insert into public.catalogue_meals (id, name, sort_order, is_active)
values ('lunch', 'Lunch', 2, true)
on conflict (id) do update set is_active = true;
insert into public.catalogue_subcategories (id, meal_id, name, sort_order, is_active)
values ('f1110000-0000-4000-8001-000000000001', 'lunch', 'RISE review fixture', 99, true);
insert into public.catalogue_dishes (id, name, dietary_type, is_active)
values
  ('f1110000-0000-4000-8002-000000000001', 'RISE review fixture dish one', 'vegetarian', true),
  ('f1110000-0000-4000-8002-000000000002', 'RISE review fixture dish two', 'vegetarian', true);
insert into public.catalogue_meal_dishes (subcategory_id, dish_id, is_active)
values
  ('f1110000-0000-4000-8001-000000000001', 'f1110000-0000-4000-8002-000000000001', true),
  ('f1110000-0000-4000-8001-000000000001', 'f1110000-0000-4000-8002-000000000002', true);

create temporary table rise_review_booking_baseline as
select count(*) as booking_count from public.customer_bookings;
grant select on rise_review_booking_baseline to service_role;

set local role service_role;
select public.publish_visit_duration_rules(
  '[{"min_people":3,"max_people":4,"dish_count":2,"duration_minutes":90,"is_exact_match":false}]'::jsonb,
  null
);
reset role;

select set_config('request.jwt.claim.sub', 'f1110000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
set local role authenticated;

select lives_ok(
  $$ select public.request_rise_duration_review('f1110000-0000-4000-8003-000000000001', '2030-01-03', 'lunch', 5, array['f1110000-0000-4000-8002-000000000001','f1110000-0000-4000-8002-000000000002']::uuid[]) $$,
  'a customer can request review for an unsupported visit'
);
select is((select count(*) from public.rise_duration_reviews), 1::bigint, 'the customer can see their request');
select is((select jsonb_array_length(dish_snapshot) from public.rise_duration_reviews), 2, 'selected dishes are snapshotted');
select is(
  public.request_rise_duration_review('f1110000-0000-4000-8003-000000000001', '2030-01-03', 'lunch', 5, array['f1110000-0000-4000-8002-000000000002','f1110000-0000-4000-8002-000000000001']::uuid[]),
  (select id from public.rise_duration_reviews),
  'a retry with the same dishes returns the existing request'
);
select throws_ok(
  $$ select public.request_rise_duration_review('f1110000-0000-4000-8003-000000000001', '2030-01-04', 'lunch', 5, array['f1110000-0000-4000-8002-000000000001','f1110000-0000-4000-8002-000000000002']::uuid[]) $$,
  'P0001', 'This request key was already used for different visit details',
  'an idempotency key cannot be reused for a different visit'
);
select throws_ok(
  $$ select public.request_rise_duration_review('f1110000-0000-4000-8003-000000000002', '2030-01-03', 'lunch', 5, array['f1110000-0000-4000-8002-000000000001','f1110000-0000-4000-8002-000000000001']::uuid[]) $$,
  'P0001', 'Choose each dish only once',
  'duplicate dishes cannot inflate the count'
);
select throws_ok(
  $$ select public.request_rise_duration_review('f1110000-0000-4000-8003-000000000002', '2030-01-03', 'lunch', 4, array['f1110000-0000-4000-8002-000000000001','f1110000-0000-4000-8002-000000000002']::uuid[]) $$,
  'P0001', 'This visit has a configured duration and does not require review',
  'a supported combination is not submitted for manual approval'
);
select throws_ok(
  $$ select public.request_rise_duration_review('f1110000-0000-4000-8003-000000000002', '2030-01-03', 'dinner', 5, array['f1110000-0000-4000-8002-000000000001','f1110000-0000-4000-8002-000000000002']::uuid[]) $$,
  'P0001', 'One or more selected dishes are unavailable for this meal',
  'dishes must be active and offered for the selected meal'
);

select set_config('request.jwt.claim.sub', 'f1110000-0000-4000-8000-000000000002', true);
select is((select count(*) from public.rise_duration_reviews), 0::bigint, 'another customer cannot see the request');
select lives_ok(
  $$ select public.request_rise_duration_review('f1110000-0000-4000-8003-000000000001', '2030-01-03', 'lunch', 5, array['f1110000-0000-4000-8002-000000000001','f1110000-0000-4000-8002-000000000002']::uuid[]) $$,
  'idempotency keys are scoped to each customer'
);
select set_config('request.jwt.claim.sub', 'f1110000-0000-4000-8000-000000000003', true);
select throws_ok(
  $$ select public.request_rise_duration_review('f1110000-0000-4000-8003-000000000003', '2030-01-03', 'lunch', 5, array['f1110000-0000-4000-8002-000000000001','f1110000-0000-4000-8002-000000000002']::uuid[]) $$,
  'P0001', 'Customer authentication required',
  'an account without a customer profile cannot submit'
);

reset role;
set local role service_role;
select throws_ok(
  $$ select public.decide_rise_duration_review((select id from public.rise_duration_reviews where customer_id = 'f1110000-0000-4000-8000-000000000001'), 'f1110000-0000-4000-8000-000000000003', 'approved', 0, null) $$,
  'P0001', 'Provide a valid review decision',
  'an approval must specify a positive duration'
);
select lives_ok(
  $$ select public.decide_rise_duration_review((select id from public.rise_duration_reviews where customer_id = 'f1110000-0000-4000-8000-000000000001'), 'f1110000-0000-4000-8000-000000000003', 'approved', 120, 'Reviewed') $$,
  'the trusted service role can approve a pending request'
);
select is(
  (select approved_duration_minutes from public.rise_duration_reviews where customer_id = 'f1110000-0000-4000-8000-000000000001'),
  120,
  'the approved duration is stored'
);
select is(
  (select reviewed_by from public.rise_duration_reviews where customer_id = 'f1110000-0000-4000-8000-000000000001'),
  'f1110000-0000-4000-8000-000000000003'::uuid,
  'the reviewer is recorded'
);
select throws_ok(
  $$ select public.decide_rise_duration_review((select id from public.rise_duration_reviews where customer_id = 'f1110000-0000-4000-8000-000000000001'), 'f1110000-0000-4000-8000-000000000003', 'approved', 150, null) $$,
  'P0001', 'The review request is missing or already decided',
  'a completed decision cannot be overwritten'
);
select lives_ok(
  $$ select public.decide_rise_duration_review((select id from public.rise_duration_reviews where customer_id = 'f1110000-0000-4000-8000-000000000002'), 'f1110000-0000-4000-8000-000000000003', 'rejected', null, 'Please change the menu') $$,
  'the trusted service role can reject a pending request'
);
select is(
  (select status from public.calculate_visit_duration(5, 2)),
  'operational_review',
  'an individual approval does not change global duration rules'
);
select is(
  (select count(*) from public.customer_bookings),
  (select booking_count from rise_review_booking_baseline),
  'review requests and decisions do not create bookings'
);

select * from finish();
rollback;
