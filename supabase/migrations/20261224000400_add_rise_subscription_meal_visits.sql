begin;

create function public.generate_rise_subscription_meal_visits(
  p_start_date date,
  p_frequency text,
  p_period_index integer,
  p_weekly_off integer,
  p_meals text[]
)
returns table (service_date date, meal_type text)
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_meals is null
    or cardinality(p_meals) not between 1 and 2
    or not (p_meals <@ array['lunch', 'dinner']::text[])
    or (
      cardinality(p_meals) = 2
      and not (p_meals @> array['lunch', 'dinner']::text[])
    )
  then
    raise exception 'Choose lunch, dinner, or both for a recurring plan';
  end if;

  return query
  select working_dates.service_date, selected_meal.meal
  from public.calculate_rise_subscription_visit_dates(
    p_start_date, p_frequency, p_period_index, p_weekly_off
  ) as working_dates
  cross join unnest(p_meals) as selected_meal(meal)
  order by working_dates.service_date,
    case selected_meal.meal when 'lunch' then 0 else 1 end;
end;
$$;

revoke all on function public.generate_rise_subscription_meal_visits(date, text, integer, integer, text[])
  from public, anon, authenticated;
grant execute on function public.generate_rise_subscription_meal_visits(date, text, integer, integer, text[])
  to authenticated, service_role;

commit;
