begin;

alter table public.platform_settings
  add constraint platform_settings_rise_hourly_rate_range
  check (
    key not in (
      'rise_rate_one_time',
      'rise_rate_weekly_once',
      'rise_rate_weekly_twice',
      'rise_rate_monthly_once',
      'rise_rate_monthly_twice'
    )
    or (
      numeric_value between 1 and 1000000
      and numeric_value = trunc(numeric_value)
    )
  );

create function public.calculate_rise_cooking_price(
  p_plan text,
  p_total_cooking_minutes integer
)
returns table (
  status text,
  hourly_rate numeric,
  price_rupees numeric
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  setting_key text;
  configured_rate numeric;
begin
  setting_key := case p_plan
    when 'one_time' then 'rise_rate_one_time'
    when 'weekly_once' then 'rise_rate_weekly_once'
    when 'weekly_twice' then 'rise_rate_weekly_twice'
    when 'monthly_once' then 'rise_rate_monthly_once'
    when 'monthly_twice' then 'rise_rate_monthly_twice'
    else null
  end;
  if setting_key is null
    or p_total_cooking_minutes is null
    or p_total_cooking_minutes <= 0
  then
    raise exception 'Choose a valid plan and cooking duration';
  end if;

  select setting.numeric_value
  into configured_rate
  from public.platform_settings as setting
  where setting.key = setting_key;

  if not found then
    return query select 'rate_not_configured'::text, null::numeric, null::numeric;
    return;
  end if;

  return query
  select 'priced'::text,
         configured_rate,
         round(configured_rate * p_total_cooking_minutes / 60);
end;
$$;

revoke all on function public.calculate_rise_cooking_price(text, integer)
  from public, anon, authenticated;
grant execute on function public.calculate_rise_cooking_price(text, integer)
  to authenticated, service_role;

commit;
