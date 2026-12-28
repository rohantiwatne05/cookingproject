begin;

alter table public.cook_payouts add column transfer_confirmed_at timestamptz;

create function public.record_confirmed_cook_payout_for_visits(
  p_cook_id uuid, p_amount numeric, p_period_label text, p_reference_note text,
  p_recorded_by uuid, p_visit_ids uuid[], p_transfer_confirmed boolean
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  payout_id uuid;
begin
  if p_transfer_confirmed is distinct from true or p_reference_note is null
    or char_length(btrim(p_reference_note)) not between 1 and 500 then
    raise exception 'Transfer confirmation and evidence are required';
  end if;
  payout_id := public.record_cook_payout_for_visits(
    p_cook_id, p_amount, p_period_label, p_reference_note, p_recorded_by, p_visit_ids
  );
  update public.cook_payouts set transfer_confirmed_at = clock_timestamp()
    where id = payout_id;
  return payout_id;
end;
$$;
revoke all on function public.record_cook_payout_for_visits(uuid,numeric,text,text,uuid,uuid[])
  from public, anon, authenticated, service_role;
revoke all on function public.record_confirmed_cook_payout_for_visits(uuid,numeric,text,text,uuid,uuid[],boolean)
  from public, anon, authenticated, service_role;
grant execute on function public.record_confirmed_cook_payout_for_visits(uuid,numeric,text,text,uuid,uuid[],boolean)
  to service_role;

commit;
