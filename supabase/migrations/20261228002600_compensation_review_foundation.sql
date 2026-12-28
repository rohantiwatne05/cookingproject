begin;

create function public.confirmed_arrival_cancellation_paise(p_service_value_paise bigint, p_cook_basis_points integer)
returns bigint language plpgsql immutable set search_path = ''
as $$
begin
  if p_service_value_paise is null or p_service_value_paise < 0
    or p_cook_basis_points is null or p_cook_basis_points not between 0 and 10000 then
    raise exception 'Invalid compensation inputs';
  end if;
  return round(p_service_value_paise::numeric * p_cook_basis_points / 20000)::bigint;
end;
$$;
revoke all on function public.confirmed_arrival_cancellation_paise(bigint, integer)
  from public, anon, authenticated, service_role;

alter table public.occurrence_earnings_ledger
  add constraint occurrence_earnings_id_occurrence_key unique (id, occurrence_id);

create table public.occurrence_earning_adjustment_reviews (
  id uuid primary key default gen_random_uuid(),
  earning_id uuid not null,
  occurrence_id uuid not null,
  amount_paise bigint not null check (amount_paise > 0),
  reason text not null check (char_length(btrim(reason)) between 1 and 500),
  approved_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default clock_timestamp(),
  foreign key (earning_id, occurrence_id)
    references public.occurrence_earnings_ledger(id, occurrence_id) on delete restrict
);
alter table public.occurrence_earning_adjustment_reviews enable row level security;
revoke all on public.occurrence_earning_adjustment_reviews from public, anon, authenticated, service_role;
grant select on public.occurrence_earning_adjustment_reviews to service_role;
create trigger occurrence_adjustment_review_immutable before update or delete
on public.occurrence_earning_adjustment_reviews for each row
execute function public.reject_occurrence_assignment_event_changes();

commit;
