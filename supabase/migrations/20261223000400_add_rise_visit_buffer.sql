begin;

insert into public.platform_settings (key, numeric_value, description)
values (
  'rise_visit_buffer_minutes',
  6,
  'Transition buffer minutes per scheduled visit'
);

alter table public.platform_settings
  add constraint platform_settings_rise_visit_buffer_range
  check (
    key <> 'rise_visit_buffer_minutes'
    or (
      numeric_value between 0 and 480
      and numeric_value = trunc(numeric_value)
    )
  );

commit;
