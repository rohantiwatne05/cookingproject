begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cook-documents', 'cook-documents', false, 750000,
  array['application/pdf', 'image/jpeg', 'image/png']);

create table public.cook_documents (
  id uuid primary key default gen_random_uuid(),
  cook_id uuid not null references public.cook_profiles(id) on delete restrict,
  kind text not null check (kind in ('identity', 'address', 'police', 'photo')),
  object_path text not null unique,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'resubmit', 'revoked')),
  is_current boolean not null default true,
  expires_on date,
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete restrict,
  review_note text check (review_note is null or char_length(review_note) <= 500)
);

create unique index cook_documents_current_kind_idx
  on public.cook_documents (cook_id, kind) where is_current;

create table public.cook_document_audit (
  id bigint generated always as identity primary key,
  document_id uuid not null references public.cook_documents(id) on delete restrict,
  actor_id uuid not null references auth.users(id) on delete restrict,
  action text not null check (action in ('submitted', 'superseded', 'approved', 'rejected', 'resubmit', 'revoked')),
  note text check (note is null or char_length(note) <= 500),
  created_at timestamptz not null default now()
);

alter table public.cook_documents enable row level security;
alter table public.cook_document_audit enable row level security;
revoke all on public.cook_documents, public.cook_document_audit from public, anon, authenticated;
grant select on public.cook_documents to authenticated;
grant select on public.cook_documents, public.cook_document_audit to service_role;
create policy "Cooks can view their documents"
  on public.cook_documents for select to authenticated
  using (cook_id = (select auth.uid()));

create policy "Cooks can upload their own documents"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'cook-documents'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
    and exists (select 1 from public.cook_profiles
      where id = (select auth.uid()) and is_active)
  );
create policy "Cooks can view their own documents"
  on storage.objects for select to authenticated
  using (bucket_id = 'cook-documents'
    and (storage.foldername(name))[1] = (select auth.uid()::text));

create function public.submit_cook_document(p_kind text, p_object_path text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  cook uuid := auth.uid();
  previous_id uuid;
  document_id uuid;
begin
  if cook is null or p_kind is null or p_kind not in ('identity', 'address', 'police', 'photo') then
    raise exception 'Invalid document submission';
  end if;
  perform 1 from public.cook_profiles where id = cook and is_active for update;
  if not found then raise exception 'Active cook profile required'; end if;
  if p_object_path is null or split_part(p_object_path, '/', 1) <> cook::text
    or not exists (select 1 from storage.objects
      where bucket_id = 'cook-documents' and name = p_object_path)
  then raise exception 'Uploaded document not found'; end if;

  update public.cook_documents set is_current = false
    where cook_id = cook and kind = p_kind and is_current
    returning id into previous_id;
  if previous_id is not null then
    insert into public.cook_document_audit(document_id, actor_id, action)
      values (previous_id, cook, 'superseded');
  end if;
  insert into public.cook_documents(cook_id, kind, object_path)
    values (cook, p_kind, p_object_path) returning id into document_id;
  insert into public.cook_document_audit(document_id, actor_id, action)
    values (document_id, cook, 'submitted');
  return document_id;
end;
$$;
revoke all on function public.submit_cook_document(text, text) from public, anon;
grant execute on function public.submit_cook_document(text, text) to authenticated;

create function public.review_cook_document(
  p_document_id uuid, p_reviewer_id uuid, p_decision text,
  p_note text default null, p_expires_on date default null
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  doc public.cook_documents%rowtype;
begin
  if p_reviewer_id is null or p_decision is null
    or p_decision not in ('approved', 'rejected', 'resubmit', 'revoked')
    or char_length(coalesce(p_note, '')) > 500
    or (p_decision = 'revoked' and length(btrim(coalesce(p_note, ''))) = 0)
    or (p_decision <> 'approved' and p_expires_on is not null)
  then raise exception 'Invalid document decision'; end if;
  select * into doc from public.cook_documents where id = p_document_id;
  if not found then raise exception 'Document not found'; end if;
  perform 1 from public.cook_profiles where id = doc.cook_id for update;
  select * into doc from public.cook_documents where id = p_document_id for update;
  if (not doc.is_current and p_decision <> 'revoked') or doc.cook_id = p_reviewer_id then
    raise exception 'Document cannot be reviewed';
  end if;
  if p_decision in ('approved', 'rejected', 'resubmit') and doc.status <> 'pending' then
    raise exception 'Only pending documents can be reviewed';
  end if;
  update public.cook_documents
    set status = p_decision, reviewed_by = p_reviewer_id, reviewed_at = now(),
        review_note = nullif(btrim(p_note), ''), expires_on = p_expires_on
    where id = doc.id;
  insert into public.cook_document_audit(document_id, actor_id, action, note)
    values (doc.id, p_reviewer_id, p_decision, nullif(btrim(p_note), ''));
end;
$$;
revoke all on function public.review_cook_document(uuid, uuid, text, text, date)
  from public, anon, authenticated;
grant execute on function public.review_cook_document(uuid, uuid, text, text, date)
  to service_role;

alter function public.find_available_cooks_internal(
  uuid, text, text, date, date, smallint[], time, time, uuid
) rename to find_available_cooks_before_documents;
revoke all on function public.find_available_cooks_before_documents(
  uuid, text, text, date, date, smallint[], time, time, uuid
) from public, anon, authenticated;

create function public.find_available_cooks_internal(
  p_address_id uuid, p_cuisine text, p_schedule_type text, p_service_date date,
  p_subscription_start_date date, p_weekdays smallint[], p_start_time time,
  p_end_time time, p_exclude_booking_id uuid
)
returns table (
  id uuid, display_name text, supported_cuisines text[], service_postal_codes text[],
  available_weekdays smallint[], available_from time, available_to time
)
language sql security definer set search_path = ''
as $$
  select available.*
  from public.find_available_cooks_before_documents(
    p_address_id, p_cuisine, p_schedule_type, p_service_date,
    p_subscription_start_date, p_weekdays, p_start_time, p_end_time, p_exclude_booking_id
  ) as available
  where (
    select count(*) from public.cook_documents as document
    where document.cook_id = available.id and document.is_current
      and document.status = 'approved'
      and (document.expires_on is null
        or document.expires_on >= (now() at time zone 'Asia/Kolkata')::date)
  ) = 4;
$$;
revoke all on function public.find_available_cooks_internal(
  uuid, text, text, date, date, smallint[], time, time, uuid
) from public, anon, authenticated;

commit;
