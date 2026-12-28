begin;

create function public.preview_rise_subscription_visit_durations(
  p_start_date date,
  p_frequency text,
  p_period_index integer,
  p_weekly_off integer,
  p_meals text[],
  p_household_size integer,
  p_visit_dishes jsonb
)
returns table (
  service_date date,
  meal_type text,
  dish_count integer,
  status text,
  duration_minutes integer,
  duration_rule_id uuid,
  duration_rule_version integer
)
language plpgsql
stable
set search_path = ''
as $$
declare
  candidate_count bigint;
begin
  if p_household_size is null or p_household_size not between 1 and 8 then
    raise exception 'Choose a valid household size';
  end if;

  if jsonb_typeof(p_visit_dishes) is distinct from 'array' then
    raise exception 'Provide a dish selection for every visit candidate';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_visit_dishes) as selections(item)
    where jsonb_typeof(selections.item) is distinct from 'object'
      or jsonb_typeof(selections.item -> 'service_date') is distinct from 'string'
      or jsonb_typeof(selections.item -> 'meal_type') is distinct from 'string'
      or jsonb_typeof(selections.item -> 'dish_count') is distinct from 'number'
      or coalesce(selections.item ->> 'dish_count', '') !~ '^[1-9][0-9]{0,8}$'
  ) then
    raise exception 'Each visit must have a date, meal, and positive integer dish count';
  end if;

  select count(*)
  into candidate_count
  from public.generate_rise_subscription_meal_visits(
    p_start_date, p_frequency, p_period_index, p_weekly_off, p_meals
  );

  if candidate_count <> jsonb_array_length(p_visit_dishes) or exists (
    select selections.item ->> 'service_date', selections.item ->> 'meal_type'
    from jsonb_array_elements(p_visit_dishes) as selections(item)
    group by selections.item ->> 'service_date', selections.item ->> 'meal_type'
    having count(*) > 1
  ) or exists (
    select to_char(generated.service_date, 'YYYY-MM-DD'), generated.meal_type
    from public.generate_rise_subscription_meal_visits(
      p_start_date, p_frequency, p_period_index, p_weekly_off, p_meals
    ) as generated
    except
    select selections.item ->> 'service_date', selections.item ->> 'meal_type'
    from jsonb_array_elements(p_visit_dishes) as selections(item)
  ) then
    raise exception 'Provide exactly one dish selection for each generated date and meal';
  end if;

  return query
  select generated.service_date, generated.meal_type,
    (selections.item ->> 'dish_count')::integer,
    duration.status, duration.duration_minutes,
    duration.duration_rule_id, duration.duration_rule_version
  from public.generate_rise_subscription_meal_visits(
    p_start_date, p_frequency, p_period_index, p_weekly_off, p_meals
  ) as generated
  join jsonb_array_elements(p_visit_dishes) as selections(item)
    on selections.item ->> 'service_date' = to_char(generated.service_date, 'YYYY-MM-DD')
    and selections.item ->> 'meal_type' = generated.meal_type
  cross join lateral public.calculate_visit_duration(
    p_household_size, (selections.item ->> 'dish_count')::integer
  ) as duration
  order by generated.service_date,
    case generated.meal_type when 'lunch' then 0 else 1 end;
end;
$$;

revoke all on function public.preview_rise_subscription_visit_durations(date, text, integer, integer, text[], integer, jsonb)
  from public, anon, authenticated;
grant execute on function public.preview_rise_subscription_visit_durations(date, text, integer, integer, text[], integer, jsonb)
  to authenticated, service_role;

commit;
