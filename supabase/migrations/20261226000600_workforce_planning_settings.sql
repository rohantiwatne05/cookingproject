begin;

create table public.workforce_meal_windows (
  id text primary key check (id in ('breakfast_lunch', 'evening_snacks', 'dinner')),
  start_minute integer not null check (start_minute between 0 and 1439),
  end_minute integer not null check (end_minute between 1 and 1440),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null,
  check (start_minute < end_minute),
  exclude using gist (int4range(start_minute, end_minute, '[)') with &&)
    deferrable initially deferred
);

alter table public.workforce_meal_windows enable row level security;
revoke all on public.workforce_meal_windows from public, anon, authenticated, service_role;
grant select on public.workforce_meal_windows to service_role;

insert into public.workforce_meal_windows (id, start_minute, end_minute)
values ('breakfast_lunch', 360, 900),
       ('evening_snacks', 900, 1080),
       ('dinner', 1080, 1320);

insert into public.platform_settings (key, numeric_value, description)
values ('workforce_reserve_percentage', 20, 'Workforce hiring reserve percentage');

alter table public.platform_settings
  add constraint platform_settings_workforce_reserve_range check (
    key <> 'workforce_reserve_percentage'
    or (numeric_value between 0 and 99 and numeric_value = trunc(numeric_value))
  );

create function public.update_workforce_planning_settings(
  p_windows jsonb,
  p_reserve integer,
  p_updated_by uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_updated_by is null or p_reserve is null or p_reserve not between 0 and 99
    or jsonb_typeof(p_windows) is distinct from 'array'
    or jsonb_array_length(p_windows) <> 3 then
    raise exception 'Choose valid meal windows and reserve percentage';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_windows) as entry(value)
    where jsonb_typeof(value) is distinct from 'object'
      or jsonb_typeof(value -> 'id') is distinct from 'string'
      or value ->> 'id' not in ('breakfast_lunch', 'evening_snacks', 'dinner')
      or coalesce(value ->> 'start_minute', '') !~ '^[0-9]{1,4}$'
      or coalesce(value ->> 'end_minute', '') !~ '^[0-9]{1,4}$'
  ) or (select count(distinct value ->> 'id') from jsonb_array_elements(p_windows) as entry(value)) <> 3 then
    raise exception 'Choose valid meal windows and reserve percentage';
  end if;
  lock table public.workforce_meal_windows in share row exclusive mode;
  update public.workforce_meal_windows as meal_window
  set start_minute = (entry.value ->> 'start_minute')::integer,
      end_minute = (entry.value ->> 'end_minute')::integer,
      updated_by = p_updated_by,
      updated_at = now()
  from jsonb_array_elements(p_windows) as entry(value)
  where meal_window.id = entry.value ->> 'id';
  if not found or (select count(*) from public.workforce_meal_windows) <> 3 then
    raise exception 'Meal window configuration is incomplete';
  end if;
  update public.platform_settings
  set numeric_value = p_reserve, updated_by = p_updated_by, updated_at = now()
  where key = 'workforce_reserve_percentage';
  if not found then
    raise exception 'Workforce reserve configuration is missing';
  end if;
end;
$$;

revoke all on function public.update_workforce_planning_settings(jsonb, integer, uuid)
  from public, anon, authenticated;
grant execute on function public.update_workforce_planning_settings(jsonb, integer, uuid)
  to service_role;

commit;
