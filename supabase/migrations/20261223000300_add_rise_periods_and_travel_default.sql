begin;

insert into public.platform_settings (key, numeric_value, description)
values (
  'rise_default_travel_minutes',
  20,
  'Temporary estimated travel minutes per trip between customer visits'
);

alter table public.platform_settings
  add constraint platform_settings_rise_travel_minutes_range
  check (
    key <> 'rise_default_travel_minutes'
    or (
      numeric_value between 1 and 480
      and numeric_value = trunc(numeric_value)
    )
  );

create function public.calculate_rise_subscription_period(
  p_start_date date,
  p_frequency text,
  p_period_index integer
)
returns table (
  period_start date,
  period_end_exclusive date
)
language plpgsql
immutable
security definer
set search_path = ''
as $$
begin
  if p_start_date is null or p_frequency is null
    or p_frequency not in ('weekly', 'monthly')
    or p_period_index is null or p_period_index < 0
  then
    raise exception 'Choose a valid subscription start, frequency and period';
  end if;

  if p_frequency = 'weekly' then
    return query
    select p_start_date + (p_period_index * 7),
           p_start_date + ((p_period_index + 1) * 7);
    return;
  end if;

  return query
  select public.monthly_recurrence_date(p_start_date, p_period_index),
         public.monthly_recurrence_date(p_start_date, p_period_index + 1);
end;
$$;

revoke all on function public.calculate_rise_subscription_period(date, text, integer)
  from public, anon, authenticated;
grant execute on function public.calculate_rise_subscription_period(date, text, integer)
  to authenticated, service_role;

commit;
