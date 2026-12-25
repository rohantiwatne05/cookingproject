begin;

create function public.calculate_rise_subscription_visit_dates(
  p_start_date date,
  p_frequency text,
  p_period_index integer,
  p_weekly_off integer
)
returns table (service_date date)
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_weekly_off is null or p_weekly_off not between 1 and 7 then
    raise exception 'Choose a weekly off from Monday (1) to Sunday (7)';
  end if;

  return query
  select period.period_start + days.day_offset
  from public.calculate_rise_subscription_period(
    p_start_date, p_frequency, p_period_index
  ) as period
  cross join generate_series(
    0, period.period_end_exclusive - period.period_start - 1
  ) as days(day_offset)
  where extract(isodow from period.period_start + days.day_offset) <> p_weekly_off
  order by period.period_start + days.day_offset;
end;
$$;

revoke all on function public.calculate_rise_subscription_visit_dates(date, text, integer, integer)
  from public, anon, authenticated;
grant execute on function public.calculate_rise_subscription_visit_dates(date, text, integer, integer)
  to authenticated, service_role;

commit;
