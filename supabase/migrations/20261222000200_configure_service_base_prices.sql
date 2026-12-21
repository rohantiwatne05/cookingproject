insert into public.platform_settings (key, numeric_value, description)
values
  (
    'service_price_one_time_60_minutes',
    119,
    'Launch base price for a one-time 60-minute home-cooking visit'
  ),
  (
    'service_price_weekly_60_minutes',
    1680,
    'Launch base price for a weekly 60-minute home-cooking visit'
  ),
  (
    'service_price_monthly_60_minutes',
    4799,
    'Launch base price for a monthly 60-minute home-cooking visit'
  )
on conflict (key) do nothing;

alter table public.platform_settings
  add constraint platform_settings_service_price_range
  check (
    key not in (
      'service_price_one_time_60_minutes',
      'service_price_weekly_60_minutes',
      'service_price_monthly_60_minutes'
    )
    or (
      numeric_value between 1 and 1000000
      and numeric_value = trunc(numeric_value)
    )
  );
