begin;

select plan(4);

insert into auth.users (id, email, raw_user_meta_data)
values (
  'f7000000-0000-4000-8000-000000000001',
  'email-customer@example.test',
  '{"account_type":"customer","full_name":"Test Customer","contact_phone":"+919876543210"}'::jsonb
);

select is(
  (select contact_phone from public.customer_profiles
   where user_id = 'f7000000-0000-4000-8000-000000000001'),
  '+919876543210',
  'customer contact phone is saved without using it for authentication'
);

insert into auth.users (id, email, raw_user_meta_data)
values (
  'f7000000-0000-4000-8000-000000000002',
  'legacy-customer@example.test',
  '{"account_type":"customer","full_name":"Legacy Customer"}'::jsonb
);

select is(
  (select contact_phone from public.customer_profiles
   where user_id = 'f7000000-0000-4000-8000-000000000002'),
  null::text,
  'existing registration without a contact phone still works'
);

select throws_like(
  $$ insert into auth.users (id, email, raw_user_meta_data)
     values (
       'f7000000-0000-4000-8000-000000000003',
       'invalid-customer@example.test',
       '{"account_type":"customer","full_name":"Invalid Customer","contact_phone":"bad"}'::jsonb
     ) $$,
  '%violates check constraint%',
  'invalid customer contact phone numbers are rejected'
);

select ok(
  (select phone is null and phone_confirmed_at is null from auth.users
   where id = 'f7000000-0000-4000-8000-000000000001'),
  'customer contact phone does not create a verified phone identity'
);

select * from finish();
rollback;
