create or replace function public.update_cook_profile(
  p_full_name text,
  p_experience_years smallint,
  p_bio text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  cook_id uuid := auth.uid();
begin
  if cook_id is null then
    raise exception 'Authentication required';
  end if;
  if p_full_name is null or char_length(btrim(p_full_name)) not between 2 and 100 then
    raise exception 'Enter a valid cook name';
  end if;
  if p_experience_years is not null and p_experience_years not between 0 and 60 then
    raise exception 'Experience must be between 0 and 60 years';
  end if;
  if p_bio is not null and char_length(btrim(p_bio)) > 1000 then
    raise exception 'Introduction is too long';
  end if;

  update public.cook_applications
  set
    full_name = btrim(p_full_name),
    experience_years = p_experience_years,
    bio = nullif(btrim(p_bio), '')
  where user_id = cook_id
    and status = 'approved';

  if not found then
    raise exception 'Approved cook profile not found';
  end if;

  update public.cook_profiles
  set
    display_name = btrim(p_full_name),
    experience_years = p_experience_years,
    bio = nullif(btrim(p_bio), '')
  where id = cook_id
    and is_active;
end;
$$;

create or replace function public.update_cook_skills(
  p_supported_cuisines text[],
  p_can_cook_non_veg boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  cook_id uuid := auth.uid();
begin
  if cook_id is null then
    raise exception 'Authentication required';
  end if;
  if p_supported_cuisines is null
    or cardinality(p_supported_cuisines) = 0
    or not (
      p_supported_cuisines <@ array[
        'North Indian', 'South Indian', 'Maharashtrian', 'Gujarati',
        'Punjabi', 'Bengali', 'Other'
      ]::text[]
    )
    or cardinality(p_supported_cuisines) <> (
      select count(distinct cuisine)::integer
      from unnest(p_supported_cuisines) as cuisine
    )
  then
    raise exception 'Choose valid, unique cuisines';
  end if;

  update public.cook_applications
  set
    supported_cuisines = p_supported_cuisines,
    can_cook_non_veg = coalesce(p_can_cook_non_veg, false)
  where user_id = cook_id
    and status = 'approved';

  if not found then
    raise exception 'Approved cook profile not found';
  end if;

  update public.cook_profiles
  set
    supported_cuisines = p_supported_cuisines,
    can_cook_non_veg = coalesce(p_can_cook_non_veg, false)
  where id = cook_id
    and is_active;
end;
$$;

create or replace function public.update_cook_availability(
  p_service_postal_codes text[],
  p_available_weekdays smallint[],
  p_available_from time,
  p_available_to time
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  cook_id uuid := auth.uid();
begin
  if cook_id is null then
    raise exception 'Authentication required';
  end if;
  if not public.is_valid_cook_postal_codes(p_service_postal_codes)
    or cardinality(p_service_postal_codes) > 20
    or cardinality(p_service_postal_codes) <> (
      select count(distinct postal_code)::integer
      from unnest(p_service_postal_codes) as postal_code
    )
  then
    raise exception 'Choose valid, unique service PIN codes';
  end if;
  if p_available_weekdays is null
    or cardinality(p_available_weekdays) not between 1 and 7
    or not (p_available_weekdays <@ array[1,2,3,4,5,6,7]::smallint[])
    or cardinality(p_available_weekdays) <> (
      select count(distinct weekday)::integer
      from unnest(p_available_weekdays) as weekday
    )
    or p_available_from is null
    or p_available_to is null
    or p_available_from >= p_available_to
  then
    raise exception 'Choose valid availability days and hours';
  end if;

  if exists (
    select 1
    from public.customer_bookings as booking
    where booking.cook_id = cook_id
      and booking.status = 'confirmed'
      and (
        booking.schedule_type = 'recurring'
        and (
          not (booking.weekdays <@ p_available_weekdays)
          or p_available_from > booking.start_time
          or p_available_to < booking.end_time
        )
      )
  ) then
    raise exception 'Availability conflicts with a confirmed booking';
  end if;

  update public.cook_applications
  set
    service_postal_codes = p_service_postal_codes,
    available_weekdays = p_available_weekdays,
    available_from = p_available_from,
    available_to = p_available_to
  where user_id = cook_id
    and status = 'approved';

  if not found then
    raise exception 'Approved cook profile not found';
  end if;

  update public.cook_profiles
  set
    service_postal_codes = p_service_postal_codes,
    available_weekdays = p_available_weekdays,
    available_from = p_available_from,
    available_to = p_available_to
  where id = cook_id
    and is_active;
end;
$$;

revoke all on function public.update_cook_profile(text, smallint, text)
  from public, anon;
revoke all on function public.update_cook_skills(text[], boolean)
  from public, anon;
revoke all on function public.update_cook_availability(text[], smallint[], time, time)
  from public, anon;

grant execute on function public.update_cook_profile(text, smallint, text)
  to authenticated;
grant execute on function public.update_cook_skills(text[], boolean)
  to authenticated;
grant execute on function public.update_cook_availability(text[], smallint[], time, time)
  to authenticated;
