begin;

create function public.protect_occurrence_backed_legacy_history()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if old.booking_id is not null then
    perform 1 from public.customer_bookings where id = old.booking_id for update;
    if exists (select 1 from public.booking_occurrences where booking_id = old.booking_id) then
      raise exception 'Individual visits exist for this booking; legacy history must be retained';
    end if;
  end if;
  return old;
end;
$$;
revoke all on function public.protect_occurrence_backed_legacy_history()
  from public, anon, authenticated, service_role;
create trigger protect_occurrence_backed_legacy_history
before delete on public.booking_visits
for each row execute function public.protect_occurrence_backed_legacy_history();

commit;
