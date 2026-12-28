begin;

create table public.monthly_package_pricing (
  frequency text primary key check (frequency in ('monthly_once', 'monthly_twice')),
  price_paise integer not null check (price_paise between 1 and 100000000),
  duration_days integer not null check (duration_days between 1 and 366),
  visit_count integer not null check (visit_count between 1 and 732),
  enabled boolean not null,
  version integer not null default 1 check (version > 0),
  updated_at timestamptz not null default clock_timestamp(),
  updated_by uuid references auth.users(id) on delete restrict
);
insert into public.monthly_package_pricing (frequency, price_paise, duration_days, visit_count, enabled)
values ('monthly_once', 349900, 30, 26, true), ('monthly_twice', 629900, 30, 52, true);

create table public.monthly_package_pricing_audit (
  id bigint generated always as identity primary key,
  frequency text not null references public.monthly_package_pricing(frequency) on delete restrict,
  previous_value jsonb not null,
  new_value jsonb not null,
  actor_id uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default clock_timestamp()
);
alter table public.monthly_package_pricing enable row level security;
alter table public.monthly_package_pricing_audit enable row level security;
revoke all on public.monthly_package_pricing, public.monthly_package_pricing_audit
  from public, anon, authenticated, service_role;
grant select on public.monthly_package_pricing, public.monthly_package_pricing_audit to service_role;

create function public.get_monthly_package_pricing()
returns setof public.monthly_package_pricing
language sql stable security definer set search_path = ''
as $$ select * from public.monthly_package_pricing order by frequency; $$;
revoke all on function public.get_monthly_package_pricing() from public, anon, authenticated;
grant execute on function public.get_monthly_package_pricing() to service_role;

create function public.update_monthly_package_pricing(
  p_frequency text, p_price_paise integer, p_duration_days integer,
  p_visit_count integer, p_enabled boolean, p_expected_version integer, p_admin_id uuid
)
returns public.monthly_package_pricing
language plpgsql security definer set search_path = ''
as $$
declare
  previous public.monthly_package_pricing%rowtype;
  updated public.monthly_package_pricing%rowtype;
begin
  if p_frequency is null or p_frequency not in ('monthly_once', 'monthly_twice')
    or p_price_paise is null or p_price_paise not between 1 and 100000000
    or p_duration_days is null or p_duration_days not between 1 and 366
    or p_visit_count is null or p_visit_count not between 1 and 732
    or p_enabled is null or p_expected_version is null or p_admin_id is null
    or not exists (select 1 from auth.users where id = p_admin_id)
  then raise exception 'Invalid monthly package settings'; end if;

  select * into strict previous from public.monthly_package_pricing
    where frequency = p_frequency for update;
  if previous.version <> p_expected_version then
    raise exception 'Package settings changed; refresh and try again';
  end if;
  update public.monthly_package_pricing set
    price_paise = p_price_paise, duration_days = p_duration_days,
    visit_count = p_visit_count, enabled = p_enabled,
    version = version + 1, updated_at = clock_timestamp(), updated_by = p_admin_id
  where frequency = p_frequency returning * into updated;
  insert into public.monthly_package_pricing_audit (frequency, previous_value, new_value, actor_id)
  values (p_frequency, to_jsonb(previous), to_jsonb(updated), p_admin_id);
  return updated;
end;
$$;
revoke all on function public.update_monthly_package_pricing(text, integer, integer, integer, boolean, integer, uuid)
  from public, anon, authenticated;
grant execute on function public.update_monthly_package_pricing(text, integer, integer, integer, boolean, integer, uuid)
  to service_role;

create function public.preview_monthly_package(
  p_start_date date, p_frequency text, p_weekly_off smallint
)
returns table (
  activation_date date, expiry_date date, duration_days integer, visit_count integer,
  price_paise integer, pricing_version integer, weekly_off_dates date[],
  schedule_supported boolean
)
language plpgsql stable security definer set search_path = ''
as $$
declare
  setting public.monthly_package_pricing%rowtype;
  off_dates date[];
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_start_date is null or p_frequency is null
    or p_frequency not in ('monthly_once', 'monthly_twice')
    or p_weekly_off is null or p_weekly_off not between 1 and 7
  then raise exception 'Choose a valid package start, frequency and weekly off'; end if;
  select * into setting from public.monthly_package_pricing
    where frequency = p_frequency and enabled;
  if not found then raise exception 'Monthly package is unavailable'; end if;
  select coalesce(array_agg(day_date order by day_date), array[]::date[]) into off_dates
  from (
    select p_start_date + day_offset as day_date
    from generate_series(0, setting.duration_days - 1) as days(day_offset)
    where extract(isodow from p_start_date + day_offset) = p_weekly_off
    order by day_offset limit 4
  ) as off_days;
  return query select p_start_date, p_start_date + setting.duration_days - 1,
    setting.duration_days, setting.visit_count, setting.price_paise, setting.version,
    off_dates, setting.duration_days = 30 and cardinality(off_dates) = 4
      and setting.visit_count = case when p_frequency = 'monthly_once' then 26 else 52 end;
end;
$$;
revoke all on function public.preview_monthly_package(date, text, smallint) from public, anon;
grant execute on function public.preview_monthly_package(date, text, smallint) to authenticated;
revoke execute on function public.calculate_monthly_package_terms(date, text, smallint)
  from authenticated;

create or replace function public.calculate_booking_quote(p_frequency text, p_duration_minutes integer)
returns table (
  pricing_key text, pricing_updated_at timestamptz, base_price integer,
  per_visit_price integer, visit_count integer, total integer
)
language plpgsql security definer set search_path = ''
as $$
declare
  setting public.platform_settings%rowtype;
  calculated_price integer;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_frequency is distinct from 'one_time' or p_duration_minutes is null
    or p_duration_minutes not between 1 and 150 then
    raise exception 'Invalid quote frequency or duration';
  end if;
  select * into setting from public.platform_settings where key = 'service_price_one_time_60_minutes';
  if not found or setting.numeric_value < 1 or setting.numeric_value > 1000000
    or setting.numeric_value <> trunc(setting.numeric_value) then
    raise exception 'Service price is not configured';
  end if;
  calculated_price := round(setting.numeric_value * p_duration_minutes / 60)::integer;
  return query select setting.key, setting.updated_at, setting.numeric_value::integer,
    calculated_price, 1, calculated_price;
end;
$$;

commit;
