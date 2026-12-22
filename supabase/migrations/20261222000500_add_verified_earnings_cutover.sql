begin;

create table public.cook_earnings_policy (
  id boolean primary key default true check (id),
  verified_visits_from timestamptz not null default statement_timestamp()
);

insert into public.cook_earnings_policy (id) values (true);

alter table public.cook_earnings_policy enable row level security;
revoke all on public.cook_earnings_policy from public, anon, authenticated;
grant select on public.cook_earnings_policy to service_role;

commit;
