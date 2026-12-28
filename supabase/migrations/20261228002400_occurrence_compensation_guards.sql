begin;

alter table public.occurrence_earnings_ledger
  add column currency text not null default 'INR' check (currency = 'INR'),
  add column uncollected_paise bigint check (uncollected_paise >= 0),
  add constraint blocked_earning_has_no_unverified_financial_values check (
    eligible_service_value_paise is null and collected_paise is null
    and discount_subsidy_paise is null and uncollected_paise is null
    and financial_source_reference is null
  );

alter function public.transition_occurrence_visit(uuid, text, text)
  rename to transition_occurrence_visit_with_compensation;
revoke all on function public.transition_occurrence_visit_with_compensation(uuid, text, text)
  from public, anon, authenticated, service_role;

create function public.transition_occurrence_visit(p_occurrence_id uuid, p_action text, p_reason text default null)
returns text language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_action = 'arrive' and not exists (
    select 1 from public.booking_occurrences o
    join public.cook_profiles c on c.id = o.assigned_cook_id and c.is_active
    where o.id = p_occurrence_id and o.assigned_cook_id = auth.uid()
  ) then raise exception 'Occurrence not found or unavailable'; end if;
  return public.transition_occurrence_visit_with_compensation(p_occurrence_id, p_action, p_reason);
end;
$$;
revoke all on function public.transition_occurrence_visit(uuid, text, text)
  from public, anon, authenticated, service_role;
grant execute on function public.transition_occurrence_visit(uuid, text, text) to authenticated;

commit;
