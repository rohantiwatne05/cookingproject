begin;

create table public.rise_duration_reviews (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references auth.users (id) on delete cascade,
  idempotency_key uuid not null,
  service_date date not null,
  meal_type text not null references public.catalogue_meals (id),
  household_size integer not null check (household_size between 1 and 8),
  dish_ids uuid[] not null check (cardinality(dish_ids) > 0),
  dish_snapshot jsonb not null check (jsonb_typeof(dish_snapshot) = 'array'),
  duration_rule_version integer not null references public.visit_duration_rule_versions (version),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  approved_duration_minutes integer check (approved_duration_minutes between 1 and 1440),
  admin_note text check (admin_note is null or char_length(admin_note) <= 1000),
  reviewed_by uuid references auth.users (id) on delete restrict,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (customer_id, idempotency_key),
  check (
    (status = 'pending' and approved_duration_minutes is null and reviewed_by is null and reviewed_at is null and admin_note is null)
    or (status = 'approved' and approved_duration_minutes is not null and reviewed_by is not null and reviewed_at is not null)
    or (status = 'rejected' and approved_duration_minutes is null and reviewed_by is not null and reviewed_at is not null)
  )
);

create index rise_duration_reviews_customer_created_idx
  on public.rise_duration_reviews (customer_id, created_at desc);
create index rise_duration_reviews_pending_idx
  on public.rise_duration_reviews (created_at)
  where status = 'pending';

alter table public.rise_duration_reviews enable row level security;
revoke all on public.rise_duration_reviews from public, anon, authenticated, service_role;
grant select on public.rise_duration_reviews to authenticated, service_role;

create policy "Customers can view their own RISE duration reviews"
  on public.rise_duration_reviews for select
  to authenticated
  using ((select auth.uid()) = customer_id);

create function public.request_rise_duration_review(
  p_idempotency_key uuid,
  p_service_date date,
  p_meal_type text,
  p_household_size integer,
  p_dish_ids uuid[]
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  customer uuid := auth.uid();
  normalized_dish_ids uuid[];
  selected_count bigint;
  selected_snapshot jsonb;
  calculated_status text;
  rule_version integer;
  existing public.rise_duration_reviews%rowtype;
  request_id uuid;
begin
  if customer is null or not exists (
    select 1 from public.customer_profiles as profile where profile.user_id = customer
  ) then
    raise exception 'Customer authentication required';
  end if;

  if p_idempotency_key is null or p_service_date is null
    or p_meal_type is null or p_meal_type not in ('breakfast', 'lunch', 'dinner', 'high_tea')
    or p_household_size is null or p_household_size not between 1 and 8
    or p_dish_ids is null or array_ndims(p_dish_ids) is distinct from 1
    or cardinality(p_dish_ids) < 1
    or exists (select 1 from unnest(p_dish_ids) as dishes(id) where dishes.id is null)
  then
    raise exception 'Provide a valid visit and dish selection';
  end if;

  select array_agg(distinct dishes.id order by dishes.id)
  into normalized_dish_ids
  from unnest(p_dish_ids) as dishes(id);

  if cardinality(normalized_dish_ids) <> cardinality(p_dish_ids) then
    raise exception 'Choose each dish only once';
  end if;

  select * into existing
  from public.rise_duration_reviews as review
  where review.customer_id = customer and review.idempotency_key = p_idempotency_key;

  if found then
    if existing.service_date is distinct from p_service_date
      or existing.meal_type is distinct from p_meal_type
      or existing.household_size is distinct from p_household_size
      or existing.dish_ids is distinct from normalized_dish_ids
    then
      raise exception 'This request key was already used for different visit details';
    end if;
    return existing.id;
  end if;

  select count(*), jsonb_agg(
    jsonb_build_object('id', dish.id, 'name', dish.name, 'dietary_type', dish.dietary_type)
    order by dish.id
  )
  into selected_count, selected_snapshot
  from public.catalogue_dishes as dish
  where dish.id = any(normalized_dish_ids)
    and dish.is_active
    and exists (
      select 1
      from public.catalogue_meal_dishes as mapping
      join public.catalogue_subcategories as subcategory on subcategory.id = mapping.subcategory_id
      join public.catalogue_meals as meal on meal.id = subcategory.meal_id
      where mapping.dish_id = dish.id and mapping.is_active
        and subcategory.is_active and meal.is_active and meal.id = p_meal_type
    );

  if selected_count <> cardinality(normalized_dish_ids) then
    raise exception 'One or more selected dishes are unavailable for this meal';
  end if;

  select duration.status, duration.duration_rule_version
  into calculated_status, rule_version
  from public.calculate_visit_duration(p_household_size, cardinality(normalized_dish_ids)) as duration;

  if calculated_status <> 'operational_review' then
    raise exception 'This visit has a configured duration and does not require review';
  end if;

  insert into public.rise_duration_reviews (
    customer_id, idempotency_key, service_date, meal_type, household_size,
    dish_ids, dish_snapshot, duration_rule_version
  ) values (
    customer, p_idempotency_key, p_service_date, p_meal_type, p_household_size,
    normalized_dish_ids, selected_snapshot, rule_version
  )
  on conflict (customer_id, idempotency_key) do nothing
  returning id into request_id;

  if request_id is not null then
    return request_id;
  end if;

  select * into existing
  from public.rise_duration_reviews as review
  where review.customer_id = customer and review.idempotency_key = p_idempotency_key;

  if existing.id is null
    or existing.service_date is distinct from p_service_date
    or existing.meal_type is distinct from p_meal_type
    or existing.household_size is distinct from p_household_size
    or existing.dish_ids is distinct from normalized_dish_ids
  then
    raise exception 'This request key was already used for different visit details';
  end if;

  return existing.id;
end;
$$;

create function public.decide_rise_duration_review(
  p_request_id uuid,
  p_reviewer_id uuid,
  p_decision text,
  p_duration_minutes integer,
  p_note text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  updated_id uuid;
begin
  if p_request_id is null or p_reviewer_id is null
    or not exists (select 1 from auth.users as reviewer where reviewer.id = p_reviewer_id)
    or p_decision is null or p_decision not in ('approved', 'rejected')
    or (p_decision = 'approved' and (p_duration_minutes is null or p_duration_minutes not between 1 and 1440))
    or (p_decision = 'rejected' and p_duration_minutes is not null)
    or (p_note is not null and char_length(btrim(p_note)) > 1000)
  then
    raise exception 'Provide a valid review decision';
  end if;

  update public.rise_duration_reviews as review
  set status = p_decision,
      approved_duration_minutes = p_duration_minutes,
      admin_note = nullif(btrim(p_note), ''),
      reviewed_by = p_reviewer_id,
      reviewed_at = now()
  where review.id = p_request_id and review.status = 'pending'
  returning review.id into updated_id;

  if updated_id is null then
    raise exception 'The review request is missing or already decided';
  end if;

  return updated_id;
end;
$$;

revoke all on function public.request_rise_duration_review(uuid, date, text, integer, uuid[])
  from public, anon, authenticated;
grant execute on function public.request_rise_duration_review(uuid, date, text, integer, uuid[])
  to authenticated;

revoke all on function public.decide_rise_duration_review(uuid, uuid, text, integer, text)
  from public, anon, authenticated, service_role;
grant execute on function public.decide_rise_duration_review(uuid, uuid, text, integer, text)
  to service_role;

commit;
