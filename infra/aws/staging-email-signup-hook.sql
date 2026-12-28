-- Run only on staging with psql -v allowed_email=<verified address>.
begin;

create schema if not exists rasoigo_staging;
revoke all on schema rasoigo_staging from public, anon, authenticated;
grant usage on schema rasoigo_staging to supabase_auth_admin;

create table if not exists rasoigo_staging.allowed_signup_emails (
  email text primary key check (email = lower(email))
);
revoke all on rasoigo_staging.allowed_signup_emails from public, anon, authenticated;
grant select on rasoigo_staging.allowed_signup_emails to supabase_auth_admin;
insert into rasoigo_staging.allowed_signup_emails (email)
values (lower(:'allowed_email'))
on conflict do nothing;

create or replace function rasoigo_staging.restrict_signup(event jsonb)
returns jsonb
language sql
stable
set search_path = pg_catalog
as $$
  select case when exists (
    select 1
    from rasoigo_staging.allowed_signup_emails
    where email = lower(event->'user'->>'email')
  ) then '{}'::jsonb else jsonb_build_object(
    'error', jsonb_build_object(
      'http_code', 403,
      'message', 'Registration is not available for this address.'
    )
  ) end;
$$;
revoke all on function rasoigo_staging.restrict_signup(jsonb) from public, anon, authenticated;
grant execute on function rasoigo_staging.restrict_signup(jsonb) to supabase_auth_admin;

commit;
