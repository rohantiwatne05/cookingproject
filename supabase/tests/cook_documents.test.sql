begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(34);

insert into auth.users (id, email, raw_user_meta_data) values
 ('ea000000-0000-4000-8000-000000000001', 'docs-customer@example.test', '{"account_type":"customer","full_name":"Test Customer"}'),
 ('ea000000-0000-4000-8000-000000000002', 'docs-cook@example.test', '{}'),
 ('ea000000-0000-4000-8000-000000000003', 'docs-admin@example.test', '{}'),
 ('ea000000-0000-4000-8000-000000000004', 'docs-other@example.test', '{}');
insert into public.service_areas (id, name, city, state, postal_codes, is_active)
values ('ea000000-0000-4000-8000-000000000005', 'Document Test', 'Pune', 'Maharashtra', array['454549'], true);
insert into public.customer_addresses
 (id, user_id, label, address_line_1, city, state, postal_code, service_area_id)
values ('ea000000-0000-4000-8000-000000000006', 'ea000000-0000-4000-8000-000000000001',
 'Home', '1 Test Street', 'Pune', 'Maharashtra', '454549', 'ea000000-0000-4000-8000-000000000005');
insert into public.cook_profiles
 (id, display_name, supported_cuisines, can_cook_non_veg, service_postal_codes, available_weekdays,
  available_from, available_to, evening_available_from, evening_available_to, is_active)
values ('ea000000-0000-4000-8000-000000000002', 'Document Cook', array['North Indian'], true,
 array['454549'], array[1,2,3,4,5,6,7]::smallint[], '08:00', '12:00', '16:00', '20:00', true);
insert into public.cook_profiles
 (display_name, supported_cuisines, can_cook_non_veg, service_postal_codes, available_weekdays,
  available_from, available_to, is_active)
select 'Document Helper ' || n, array['North Indian'], n <= 2, array['454549'],
 array[1,2,3,4,5,6,7]::smallint[], '08:00', '18:00', true from generate_series(1,10) n;
insert into public.cook_service_areas (cook_id, service_area_id)
values ('ea000000-0000-4000-8000-000000000002','ea000000-0000-4000-8000-000000000005');
update public.cook_profiles set primary_service_area_id = 'ea000000-0000-4000-8000-000000000005'
where id = 'ea000000-0000-4000-8000-000000000002';
insert into public.catalogue_meals (id, name, sort_order, is_active)
values ('breakfast', 'Breakfast', 1, true) on conflict (id) do nothing;
insert into public.catalogue_subcategories (id, meal_id, name, sort_order, is_active)
values ('ea000000-0000-4000-8000-000000000007', 'breakfast', 'Document dishes', 1, true);
insert into public.catalogue_dishes (id, name, dietary_type, is_active)
values ('ea000000-0000-4000-8000-000000000008', 'Document Dish', 'vegetarian', true);
insert into public.catalogue_meal_dishes (subcategory_id, dish_id, is_active)
values ('ea000000-0000-4000-8000-000000000007', 'ea000000-0000-4000-8000-000000000008', true);

select set_config('request.jwt.claim.sub','ea000000-0000-4000-8000-000000000001',true);
set local role authenticated;
select is((select count(*)::int from public.find_available_cooks(
 'ea000000-0000-4000-8000-000000000006', null, 'one_time',
 (now() at time zone 'Asia/Kolkata')::date + 5, null, null, '08:00','09:00')), 0,
 'missing documents block matching');
select throws_ok($$ select public.review_cook_document(
 'ea000000-0000-4000-8000-000000000010', 'ea000000-0000-4000-8000-000000000001', 'approved') $$,
 '42501', null, 'authenticated users cannot call the review RPC');
select throws_ok($$ select * from public.cook_document_audit $$,
 '42501', null, 'customers cannot read document audit history');

select set_config('request.jwt.claim.sub','ea000000-0000-4000-8000-000000000002',true);
insert into storage.objects (bucket_id, name) select 'cook-documents',
 'ea000000-0000-4000-8000-000000000002/' || kind
from unnest(array['identity','address','police','photo']) kind;
select public.submit_cook_document(kind, 'ea000000-0000-4000-8000-000000000002/' || kind)
from unnest(array['identity','address','police','photo']) kind;
select is((select count(*)::int from public.cook_documents where status = 'pending'), 4,
 'each submission has its own pending status');
select throws_ok($$ update public.cook_documents set status = 'approved' $$,
 '42501', null, 'cooks cannot approve their documents');
select throws_ok($$ delete from storage.objects where bucket_id = 'cook-documents' $$,
 '42501', 'Direct deletion from storage tables is not allowed. Use the Storage API instead.',
 'direct storage table deletion is blocked');

select set_config('request.jwt.claim.sub','ea000000-0000-4000-8000-000000000004',true);
select is((select count(*)::int from public.cook_documents), 0, 'other users cannot read document metadata');
select is((select count(*)::int from storage.objects where bucket_id = 'cook-documents'), 0,
 'other users cannot read private document objects');
select throws_ok($$ insert into storage.objects (bucket_id, name) values
 ('cook-documents', 'ea000000-0000-4000-8000-000000000002/not-owned') $$,
 '42501', null, 'other users cannot upload into the cook folder');

reset role;
set local role service_role;
select throws_ok($$ select public.review_cook_document(
 (select id from public.cook_documents where cook_id = 'ea000000-0000-4000-8000-000000000002' and kind = 'police'),
 'ea000000-0000-4000-8000-000000000002', 'approved') $$,
 'P0001', 'Document cannot be reviewed', 'a cook cannot review their own document');
select public.review_cook_document(id, 'ea000000-0000-4000-8000-000000000003', 'approved')
from public.cook_documents where cook_id = 'ea000000-0000-4000-8000-000000000002' and kind <> 'police';
reset role;
select set_config('request.jwt.claim.sub','ea000000-0000-4000-8000-000000000001',true);
set local role authenticated;
select is((select count(*)::int from public.find_available_cooks(
 'ea000000-0000-4000-8000-000000000006', null, 'one_time',
 (now() at time zone 'Asia/Kolkata')::date + 5, null, null, '08:00','09:00')), 0,
 'pending police verification blocks matching');
reset role;
set local role service_role;
select public.review_cook_document(id, 'ea000000-0000-4000-8000-000000000003', 'approved')
from public.cook_documents where cook_id = 'ea000000-0000-4000-8000-000000000002' and kind = 'police';
reset role;
set local role authenticated;
select is((select count(*)::int from public.find_available_cooks(
 'ea000000-0000-4000-8000-000000000006', null, 'one_time',
 (now() at time zone 'Asia/Kolkata')::date + 5, null, null, '08:00','09:00')), 1,
 'all four approvals allow matching');
create temporary table verified_booking as select public.create_one_time_booking_with_quote(
 'ea000000-0000-4000-8000-000000000009', 'ea000000-0000-4000-8000-000000000006',
 (now() at time zone 'Asia/Kolkata')::date + 5, '08:00', 'choose',
 'ea000000-0000-4000-8000-000000000002',
 array['ea000000-0000-4000-8000-000000000008']::uuid[], array[]::uuid[], 1::smallint, null, 119, 119) id;
select is((select count(*)::int from verified_booking), 1, 'a verified cook can be assigned');

reset role;
update public.cook_documents
set expires_on = (now() at time zone 'Asia/Kolkata')::date + 5
where cook_id = 'ea000000-0000-4000-8000-000000000002' and kind = 'police' and is_current;
set local role authenticated;
select is((select count(*)::int from public.find_available_cooks(
 'ea000000-0000-4000-8000-000000000006', null, 'one_time',
 (now() at time zone 'Asia/Kolkata')::date + 5, null, null, '10:00','11:00')), 1,
 'a document remains valid on its expiry date');
select is((select count(*)::int from public.find_available_cooks(
 'ea000000-0000-4000-8000-000000000006', null, 'one_time',
 (now() at time zone 'Asia/Kolkata')::date + 6, null, null, '10:00','11:00')), 0,
 'a future visit cannot be assigned after a mandatory document expires');
select throws_ok($$ select public.create_one_time_booking_with_quote(
 'ea000000-0000-4000-8000-000000000011', 'ea000000-0000-4000-8000-000000000006',
 (now() at time zone 'Asia/Kolkata')::date + 6, '10:00', 'choose',
 'ea000000-0000-4000-8000-000000000002',
 array['ea000000-0000-4000-8000-000000000008']::uuid[], array[]::uuid[], 1::smallint, null, 119, 119) $$,
 'P0001', 'The selected cook is no longer available',
 'customer-selected assignment rejects a document expiring before the visit');
select throws_ok($$ select public.create_one_time_booking_with_quote(
 'ea000000-0000-4000-8000-000000000012', 'ea000000-0000-4000-8000-000000000006',
 (now() at time zone 'Asia/Kolkata')::date + 6, '10:00', 'auto', null,
 array['ea000000-0000-4000-8000-000000000008']::uuid[], array[]::uuid[], 1::smallint, null, 119, 119) $$,
 'P0001', 'No cook is available for the selected address and timing',
 'automatic assignment rejects a document expiring before the visit');
select throws_ok($$ select public.reschedule_customer_booking(
 (select id from verified_booking), 'one_time',
 (now() at time zone 'Asia/Kolkata')::date + 6, null, null, '10:00', 'keep', null) $$,
 'P0001', 'The selected cook is no longer available',
 'rescheduling rejects a document expiring before the new visit');
select is((select status from public.customer_bookings where id = (select id from verified_booking)),
 'confirmed', 'future document expiry does not change an existing booking');
select is((select service_date from public.customer_bookings where id = (select id from verified_booking)),
 (now() at time zone 'Asia/Kolkata')::date + 5, 'failed rescheduling preserves the confirmed service date');

reset role;
create temporary table document_occurrence_dates as
select (now() at time zone 'Asia/Kolkata')::date + 7
  + ((2 - extract(isodow from now() at time zone 'Asia/Kolkata')::integer + 7) % 7)
  as start_date;
grant select on document_occurrence_dates to authenticated;
update public.cook_documents
set expires_on = (select start_date + 27 from document_occurrence_dates)
where cook_id = 'ea000000-0000-4000-8000-000000000002' and kind = 'police' and is_current;
set local role authenticated;
select is((select count(*)::int from public.find_available_cooks(
 'ea000000-0000-4000-8000-000000000006', null, 'recurring', null,
 (select start_date from document_occurrence_dates), array[1,2,3,4,5]::smallint[], '10:00','11:00')), 1,
 'weekly documents valid through the last occurrence in the initial 28 days allow matching');
reset role;
update public.cook_documents
set expires_on = (select start_date + 26 from document_occurrence_dates)
where cook_id = 'ea000000-0000-4000-8000-000000000002' and kind = 'police' and is_current;
set local role authenticated;
select is((select count(*)::int from public.find_available_cooks(
 'ea000000-0000-4000-8000-000000000006', null, 'recurring', null,
 (select start_date from document_occurrence_dates), array[1,2,3,4,5]::smallint[], '10:00','11:00')), 0,
 'expiry before the last weekly occurrence in the initial 28 days blocks matching');
reset role;
update public.cook_documents
set expires_on = (now() at time zone 'Asia/Kolkata')::date + 4
where cook_id = 'ea000000-0000-4000-8000-000000000002' and kind = 'police' and is_current;
set local role authenticated;
select is((select count(*)::int from public.find_available_cooks(
 'ea000000-0000-4000-8000-000000000006', null, 'recurring', null,
 (now() at time zone 'Asia/Kolkata')::date + 5, null, '10:00','11:00')), 0,
 'expiry before the first monthly occurrence blocks matching');
reset role;
update public.cook_documents
set expires_on = (now() at time zone 'Asia/Kolkata')::date + 32
where cook_id = 'ea000000-0000-4000-8000-000000000002' and kind = 'police' and is_current;
set local role authenticated;
select is((select count(*)::int from public.find_available_cooks(
 'ea000000-0000-4000-8000-000000000006', null, 'recurring', null,
 (now() at time zone 'Asia/Kolkata')::date + 5, null, '10:00','11:00')), 1,
 'a monthly occurrence with valid documents in the initial 28 days allows matching');
reset role;
update public.cook_documents set expires_on = null
where cook_id = 'ea000000-0000-4000-8000-000000000002' and kind = 'police' and is_current;
set local role authenticated;

select set_config('request.jwt.claim.sub','ea000000-0000-4000-8000-000000000002',true);
insert into storage.objects (bucket_id, name)
values ('cook-documents', 'ea000000-0000-4000-8000-000000000002/replacement');
select public.submit_cook_document('police', 'ea000000-0000-4000-8000-000000000002/replacement');
select set_config('request.jwt.claim.sub','ea000000-0000-4000-8000-000000000001',true);
select is((select count(*)::int from public.find_available_cooks(
 'ea000000-0000-4000-8000-000000000006', null, 'one_time',
 (now() at time zone 'Asia/Kolkata')::date + 6, null, null, '08:00','09:00')), 0,
 'replacement does not inherit approval');
select is((select status from public.customer_bookings where id = (select id from verified_booking)),
 'confirmed', 'document replacement preserves an existing booking');
reset role;
set local role service_role;
select public.review_cook_document(id, 'ea000000-0000-4000-8000-000000000003', 'rejected')
from public.cook_documents where cook_id = 'ea000000-0000-4000-8000-000000000002' and kind = 'police' and is_current;
reset role;
set local role authenticated;
select is((select count(*)::int from public.find_available_cooks(
 'ea000000-0000-4000-8000-000000000006', null, 'one_time',
 (now() at time zone 'Asia/Kolkata')::date + 6, null, null, '08:00','09:00')), 0,
 'rejected documents block matching');
select set_config('request.jwt.claim.sub','ea000000-0000-4000-8000-000000000002',true);
insert into storage.objects (bucket_id, name)
values ('cook-documents', 'ea000000-0000-4000-8000-000000000002/expired');
select public.submit_cook_document('police', 'ea000000-0000-4000-8000-000000000002/expired');
reset role;
set local role service_role;
select public.review_cook_document(id, 'ea000000-0000-4000-8000-000000000003',
 'approved', null, (now() at time zone 'Asia/Kolkata')::date - 1)
from public.cook_documents where cook_id = 'ea000000-0000-4000-8000-000000000002' and kind = 'police' and is_current;
reset role;
select set_config('request.jwt.claim.sub','ea000000-0000-4000-8000-000000000001',true);
set local role authenticated;
select is((select count(*)::int from public.find_available_cooks(
 'ea000000-0000-4000-8000-000000000006', null, 'one_time',
 (now() at time zone 'Asia/Kolkata')::date + 6, null, null, '08:00','09:00')), 0,
 'expired approvals block matching');
reset role;
set local role service_role;
select throws_ok($$ select public.review_cook_document(
 (select id from public.cook_documents where cook_id = 'ea000000-0000-4000-8000-000000000002' and kind = 'police' and is_current),
 'ea000000-0000-4000-8000-000000000003', 'revoked', '') $$,
 'P0001', 'Invalid document decision', 'revocation requires an audit reason');
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','ea000000-0000-4000-8000-000000000002',true);
insert into storage.objects (bucket_id, name)
values ('cook-documents', 'ea000000-0000-4000-8000-000000000002/resubmission');
select public.submit_cook_document('police', 'ea000000-0000-4000-8000-000000000002/resubmission');
reset role;
set local role service_role;
select public.review_cook_document(id, 'ea000000-0000-4000-8000-000000000003', 'resubmit', 'Please replace')
from public.cook_documents where cook_id = 'ea000000-0000-4000-8000-000000000002' and kind = 'police' and is_current;
reset role;
select is((select count(*)::int from public.cook_document_audit where action = 'resubmit'), 1,
 'resubmission request is audited');
select set_config('request.jwt.claim.sub','ea000000-0000-4000-8000-000000000001',true);
set local role authenticated;
select is((select count(*)::int from public.find_available_cooks(
 'ea000000-0000-4000-8000-000000000006', null, 'one_time',
 (now() at time zone 'Asia/Kolkata')::date + 6, null, null, '08:00','09:00')), 0,
 'resubmission request blocks matching');
select set_config('request.jwt.claim.sub','ea000000-0000-4000-8000-000000000002',true);
insert into storage.objects (bucket_id, name)
values ('cook-documents', 'ea000000-0000-4000-8000-000000000002/reuploaded');
select public.submit_cook_document('police', 'ea000000-0000-4000-8000-000000000002/reuploaded');
reset role;
set local role service_role;
select public.review_cook_document(id, 'ea000000-0000-4000-8000-000000000003', 'approved')
from public.cook_documents where cook_id = 'ea000000-0000-4000-8000-000000000002' and kind = 'police' and is_current;
select public.review_cook_document(id, 'ea000000-0000-4000-8000-000000000003', 'revoked', 'Manual deletion')
from public.cook_documents where cook_id = 'ea000000-0000-4000-8000-000000000002' and kind = 'police' and is_current;
reset role;
select is((select count(*)::int from public.cook_document_audit where action = 'revoked' and note = 'Manual deletion'), 1,
 'revocation reason is audited');
select set_config('request.jwt.claim.sub','ea000000-0000-4000-8000-000000000001',true);
set local role authenticated;
select is((select count(*)::int from public.find_available_cooks(
 'ea000000-0000-4000-8000-000000000006', null, 'one_time',
 (now() at time zone 'Asia/Kolkata')::date + 6, null, null, '08:00','09:00')), 0,
 'revoked documents block matching');
reset role;
select ok((select count(*) >= 10 from public.cook_document_audit), 'submissions and reviews are audited');
select * from finish();
rollback;
