-- Test-only substitutes for the Auth and Storage services absent from the cached database image.
do $$
begin
  if current_setting('rasoigo.disposable_bootstrap', true) is distinct from 'allow' then
    raise exception 'Disposable database bootstrap was not explicitly enabled';
  end if;
end;
$$;

alter table auth.users add column email_confirmed_at timestamptz;
alter table auth.users add column phone text;
alter table auth.users add column phone_confirmed_at timestamptz;

create table storage.buckets (
  id text primary key,
  name text not null,
  public boolean not null default false,
  file_size_limit bigint,
  allowed_mime_types text[]
);
create table storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets(id),
  name text not null
);
alter table storage.objects enable row level security;
grant select, insert, update, delete on storage.objects to authenticated, service_role;
create function storage.foldername(text) returns text[]
language sql immutable as $$ select string_to_array($1, '/') $$;

create function storage.block_test_object_deletion() returns trigger
language plpgsql as $$
begin
  raise exception using errcode = '42501',
    message = 'Direct deletion from storage tables is not allowed. Use the Storage API instead.';
end;
$$;
create trigger block_test_object_deletion
before delete on storage.objects for each statement
execute function storage.block_test_object_deletion();

create extension if not exists pgtap with schema extensions;
alter database postgres set rasoigo.disposable_test = 'phase3-occurrences';
