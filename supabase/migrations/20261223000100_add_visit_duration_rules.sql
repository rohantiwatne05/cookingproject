begin;

create table public.visit_duration_rule_versions (
  version integer generated always as identity primary key,
  active boolean not null default false,
  published_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create unique index visit_duration_rule_versions_active_idx
  on public.visit_duration_rule_versions (active)
  where active;

create table public.visit_duration_rules (
  id uuid primary key default gen_random_uuid(),
  version integer not null references public.visit_duration_rule_versions (version),
  min_people integer not null check (min_people between 1 and 8),
  max_people integer not null check (max_people between 1 and 8),
  dish_count integer not null check (dish_count >= 0),
  duration_minutes integer not null check (duration_minutes between 1 and 1440),
  is_exact_match boolean not null default false,
  check (min_people <= max_people),
  check (not is_exact_match or min_people = max_people)
);

create index visit_duration_rules_version_idx
  on public.visit_duration_rules (version);

alter table public.visit_duration_rule_versions enable row level security;
alter table public.visit_duration_rules enable row level security;
revoke all on public.visit_duration_rule_versions from public, anon, authenticated, service_role;
revoke all on public.visit_duration_rules from public, anon, authenticated, service_role;
grant select on public.visit_duration_rule_versions to service_role;
grant select on public.visit_duration_rules to service_role;

create function public.publish_visit_duration_rules(
  p_rules jsonb,
  p_published_by uuid
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_version integer;
begin
  if p_rules is null or jsonb_typeof(p_rules) <> 'array' then
    raise exception 'Duration rules must be an array';
  end if;
  if jsonb_array_length(p_rules) = 0 then
    raise exception 'At least one duration rule is required';
  end if;

  lock table public.visit_duration_rule_versions in share row exclusive mode;

  insert into public.visit_duration_rule_versions (published_by)
  values (p_published_by)
  returning version into new_version;

  insert into public.visit_duration_rules (
    version, min_people, max_people, dish_count, duration_minutes, is_exact_match
  )
  select
    new_version,
    rule.min_people,
    rule.max_people,
    rule.dish_count,
    rule.duration_minutes,
    rule.is_exact_match
  from jsonb_to_recordset(p_rules) as rule(
    min_people integer,
    max_people integer,
    dish_count integer,
    duration_minutes integer,
    is_exact_match boolean
  );

  update public.visit_duration_rule_versions
  set active = false
  where active;

  update public.visit_duration_rule_versions
  set active = true
  where version = new_version;

  return new_version;
end;
$$;

revoke all on function public.publish_visit_duration_rules(jsonb, uuid)
  from public, anon, authenticated;
grant execute on function public.publish_visit_duration_rules(jsonb, uuid)
  to service_role;

create function public.calculate_visit_duration(
  p_household_size integer,
  p_dish_count integer
)
returns table (
  status text,
  duration_minutes integer,
  duration_rule_id uuid,
  duration_rule_version integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  active_version integer;
  matching_rules uuid[];
begin
  if p_household_size is null or p_household_size not between 1 and 8
    or p_dish_count is null or p_dish_count < 0
  then
    raise exception 'Choose a valid household size and dish count';
  end if;

  select version.version
  into active_version
  from public.visit_duration_rule_versions as version
  where version.active;

  if not found then
    raise exception 'Visit duration rules are not configured';
  end if;

  select array_agg(rule.id)
  into matching_rules
  from public.visit_duration_rules as rule
  where rule.version = active_version
    and rule.is_exact_match
    and rule.min_people = p_household_size
    and rule.dish_count = p_dish_count;

  if coalesce(cardinality(matching_rules), 0) = 0 then
    select array_agg(rule.id)
    into matching_rules
    from public.visit_duration_rules as rule
    where rule.version = active_version
      and not rule.is_exact_match
      and p_household_size between rule.min_people and rule.max_people
      and rule.dish_count = p_dish_count;
  end if;

  if coalesce(cardinality(matching_rules), 0) <> 1 then
    return query
    select 'operational_review'::text, null::integer, null::uuid, active_version;
    return;
  end if;

  return query
  select 'resolved'::text, rule.duration_minutes, rule.id, rule.version
  from public.visit_duration_rules as rule
  where rule.id = matching_rules[1];
end;
$$;

revoke all on function public.calculate_visit_duration(integer, integer)
  from public, anon, authenticated;
grant execute on function public.calculate_visit_duration(integer, integer)
  to authenticated, service_role;

select public.publish_visit_duration_rules(
  '[
    {"min_people":1,"max_people":2,"dish_count":2,"duration_minutes":60,"is_exact_match":false},
    {"min_people":3,"max_people":4,"dish_count":2,"duration_minutes":90,"is_exact_match":false},
    {"min_people":4,"max_people":5,"dish_count":3,"duration_minutes":120,"is_exact_match":false},
    {"min_people":5,"max_people":6,"dish_count":3,"duration_minutes":150,"is_exact_match":false},
    {"min_people":6,"max_people":7,"dish_count":4,"duration_minutes":210,"is_exact_match":false},
    {"min_people":7,"max_people":8,"dish_count":5,"duration_minutes":240,"is_exact_match":false},
    {"min_people":5,"max_people":5,"dish_count":3,"duration_minutes":120,"is_exact_match":true}
  ]'::jsonb,
  null
);

commit;
