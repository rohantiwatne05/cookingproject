begin;

alter table public.cook_profiles
  add column primary_service_area_id uuid,
  add constraint cook_primary_locality_in_coverage
    foreign key (id, primary_service_area_id)
    references public.cook_service_areas (cook_id, service_area_id)
    deferrable initially deferred;

create function public.set_cook_localities(
  p_cook_id uuid,
  p_service_area_ids uuid[],
  p_primary_service_area_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_service_area_ids is null
    or cardinality(p_service_area_ids) not between 1 and 100
    or cardinality(p_service_area_ids) <> (
      select count(distinct area_id) from unnest(p_service_area_ids) as area_id
    )
    or p_primary_service_area_id is null
    or not (p_primary_service_area_id = any(p_service_area_ids))
  then
    raise exception 'Choose valid, unique localities and a primary locality';
  end if;

  perform 1 from public.cook_profiles where id = p_cook_id for update;
  if not found then
    raise exception 'Cook profile not found';
  end if;

  if exists (
    select 1
    from unnest(p_service_area_ids) as selected(id)
    left join public.service_areas as area
      on area.id = selected.id and area.is_active
    where area.id is null
  ) then
    raise exception 'Choose active localities';
  end if;

  delete from public.cook_service_areas where cook_id = p_cook_id;
  insert into public.cook_service_areas (cook_id, service_area_id)
  select p_cook_id, area_id from unnest(p_service_area_ids) as area_id;

  update public.cook_profiles
  set primary_service_area_id = p_primary_service_area_id
  where id = p_cook_id;
end;
$$;

revoke all on function public.set_cook_localities(uuid, uuid[], uuid)
  from public, anon, authenticated, service_role;

create function public.update_cook_localities(
  p_service_area_ids uuid[],
  p_primary_service_area_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_cook uuid := auth.uid();
begin
  if current_cook is null then
    raise exception 'Authentication required';
  end if;
  perform 1 from public.cook_profiles
  where id = current_cook and is_active
  for update;
  if not found then
    raise exception 'Active cook profile not found';
  end if;
  perform public.set_cook_localities(
    current_cook, p_service_area_ids, p_primary_service_area_id
  );
end;
$$;

revoke all on function public.update_cook_localities(uuid[], uuid)
  from public, anon, authenticated;
grant execute on function public.update_cook_localities(uuid[], uuid)
  to authenticated;

create function public.admin_set_cook_localities(
  p_cook_id uuid,
  p_service_area_ids uuid[],
  p_primary_service_area_id uuid
)
returns void
language sql
security definer
set search_path = ''
as $$
  select public.set_cook_localities(
    p_cook_id, p_service_area_ids, p_primary_service_area_id
  );
$$;

revoke all on function public.admin_set_cook_localities(uuid, uuid[], uuid)
  from public, anon, authenticated;
grant execute on function public.admin_set_cook_localities(uuid, uuid[], uuid)
  to service_role;

commit;
