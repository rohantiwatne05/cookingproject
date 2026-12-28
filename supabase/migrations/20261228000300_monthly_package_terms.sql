begin;

create function public.calculate_monthly_package_terms(
  p_start_date date,
  p_frequency text,
  p_weekly_off smallint
)
returns table (
  activation_date date,
  expiry_date date,
  included_visits integer,
  weekly_off_days integer,
  eligible_service_days integer,
  calendar_matches_entitlement boolean
)
language plpgsql
immutable
set search_path = ''
as $$
declare
  off_days integer;
begin
  if p_start_date is null or p_frequency is null
    or p_frequency not in ('monthly_once', 'monthly_twice')
    or p_weekly_off is null or p_weekly_off not between 1 and 7
  then
    raise exception 'Choose a valid package start, frequency and weekly off';
  end if;

  select count(*)::integer into off_days
  from generate_series(0, 29) as days(day_offset)
  where extract(isodow from p_start_date + days.day_offset) = p_weekly_off;

  return query select p_start_date, p_start_date + 29,
    case when p_frequency = 'monthly_once' then 26 else 52 end,
    off_days, 30 - off_days, off_days = 4;
end;
$$;
revoke all on function public.calculate_monthly_package_terms(date, text, smallint)
  from public, anon, authenticated;
grant execute on function public.calculate_monthly_package_terms(date, text, smallint)
  to authenticated;

commit;
