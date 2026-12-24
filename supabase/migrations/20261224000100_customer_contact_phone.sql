begin;

alter table public.customer_profiles
  add column contact_phone text
  check (contact_phone is null or contact_phone ~ '^\+91[6-9][0-9]{9}$');

create or replace function public.handle_new_customer_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.raw_user_meta_data ->> 'account_type' = 'customer' then
    insert into public.customer_profiles (user_id, full_name, contact_phone)
    values (
      new.id,
      coalesce(nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''), 'Customer'),
      nullif(btrim(new.raw_user_meta_data ->> 'contact_phone'), '')
    );
  end if;

  return new;
end;
$$;

commit;
