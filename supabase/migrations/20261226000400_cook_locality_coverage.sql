begin;

do $$
declare
  locality record;
  matching_count integer;
begin
  for locality in
    select * from (values
      ('Kharadi', '411014'),
      ('Keshav Nagar, Mundhwa', '411036'),
      ('Magarpatta City, Hadapsar', '411028')
    ) as locations(name, postal_code)
  loop
    select count(*) into matching_count
    from public.service_areas as area
    where lower(btrim(area.name)) = lower(locality.name);

    if matching_count > 1 or exists (
      select 1 from public.service_areas as area
      where lower(btrim(area.name)) = lower(locality.name)
        and (
          lower(btrim(area.city)) <> 'pune'
          or lower(btrim(area.state)) <> 'maharashtra'
          or not area.is_active
          or not (area.postal_codes @> array[locality.postal_code])
        )
    ) then
      raise exception 'Review existing service-area configuration for % before applying this migration',
        locality.name;
    end if;

    if matching_count = 0 then
      insert into public.service_areas (name, city, state, postal_codes, is_active)
      values (locality.name, 'Pune', 'Maharashtra', array[locality.postal_code], true);
    end if;
  end loop;
end;
$$;

create table public.cook_service_areas (
  cook_id uuid not null references public.cook_profiles (id) on delete cascade,
  service_area_id uuid not null references public.service_areas (id) on delete restrict,
  primary key (cook_id, service_area_id)
);

create index cook_service_areas_area_idx
  on public.cook_service_areas (service_area_id, cook_id);

alter table public.cook_service_areas enable row level security;
revoke all on public.cook_service_areas from public, anon, authenticated, service_role;
grant select on public.cook_service_areas to authenticated, service_role;

create policy "Cooks can view their own service areas"
  on public.cook_service_areas for select
  to authenticated
  using (cook_id = (select auth.uid()));

create function public.update_cook_service_areas(p_service_area_ids uuid[])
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
  if p_service_area_ids is null
    or cardinality(p_service_area_ids) > 100
    or cardinality(p_service_area_ids) <> (
      select count(distinct area_id) from unnest(p_service_area_ids) as area_id
    )
  then
    raise exception 'Choose valid, unique service areas';
  end if;

  perform 1 from public.cook_profiles
  where id = current_cook and is_active
  for update;
  if not found then
    raise exception 'Active cook profile not found';
  end if;

  if exists (
    select 1
    from unnest(p_service_area_ids) as selected(id)
    left join public.service_areas as area
      on area.id = selected.id and area.is_active
    where area.id is null
  ) then
    raise exception 'Choose active service areas';
  end if;

  delete from public.cook_service_areas where cook_id = current_cook;
  insert into public.cook_service_areas (cook_id, service_area_id)
  select current_cook, area_id from unnest(p_service_area_ids) as area_id;
end;
$$;

revoke all on function public.update_cook_service_areas(uuid[])
  from public, anon, authenticated;
grant execute on function public.update_cook_service_areas(uuid[])
  to authenticated;

commit;
