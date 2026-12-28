-- Run only through reset-disposable-bookings.sh against a disposable database.
-- The test database must also have rasoigo.disposable_test set to
-- 'phase3-architecture-reset' at database scope. No production migration is made.
begin;

do $$
begin
  if current_setting('rasoigo.disposable_test', true) is distinct from 'phase3-architecture-reset' then
    raise exception 'This database is not marked for the disposable architecture reset';
  end if;
end;
$$;

lock table public.customer_bookings, public.booking_occurrences, public.booking_visits,
  public.booking_quotes, public.booking_visit_codes, public.booking_destinations,
  public.booking_occurrence_assignments, public.booking_occurrence_assignment_audit,
  public.booking_occurrence_assignment_events, public.recurring_occurrence_revalidations,
  public.booking_parent_change_events,
  public.recurring_occurrence_exceptions, public.recurring_occurrence_exception_audit,
  public.cook_support_requests, public.cook_payout_visits,
  public.historical_visit_reconciliations in share row exclusive mode;
create temporary table reset_booking_ids on commit drop as
  select id from public.customer_bookings;
create temporary table reset_occurrence_ids on commit drop as
  select id from public.booking_occurrences where booking_id in (select id from reset_booking_ids);
create temporary table reset_visit_ids on commit drop as
  select id from public.booking_visits
  where booking_id in (select id from reset_booking_ids)
     or occurrence_id in (select id from reset_occurrence_ids);

do $$
begin
  -- New foreign keys must be reviewed before an existing cascade can delete unrelated data.
  if exists (
    select 1 from pg_catalog.pg_constraint
    where contype = 'f'
      and confrelid in (
        'public.customer_bookings'::regclass, 'public.booking_occurrences'::regclass,
        'public.booking_visits'::regclass, 'public.booking_quotes'::regclass,
        'public.booking_occurrence_assignments'::regclass,
        'public.booking_visit_codes'::regclass, 'public.cook_payout_visits'::regclass,
        'public.historical_visit_reconciliations'::regclass,
        'public.recurring_occurrence_exceptions'::regclass,
        'public.recurring_occurrence_revalidations'::regclass
      )
      and conname <> all (array[
        'cook_support_requests_booking_id_fkey', 'booking_visits_booking_id_fkey',
        'booking_destinations_booking_id_fkey', 'booking_occurrence_assignments_booking_id_fkey',
        'booking_occurrence_assignment_audit_booking_id_fkey',
        'recurring_occurrence_revalidations_booking_id_fkey',
        'recurring_occurrence_exceptions_booking_id_fkey', 'booking_quotes_booking_id_fkey',
        'booking_occurrences_booking_id_fkey', 'booking_visit_codes_visit_id_fkey',
        'booking_parent_change_events_booking_id_fkey',
        'cook_payout_visits_visit_id_fkey', 'historical_visit_reconciliations_visit_id_fkey',
        'booking_visits_occurrence_date_fkey', 'booking_occurrence_assignment_events_occurrence_id_fkey',
        'recurring_occurrence_exception_aud_booking_id_service_date_fkey'
      ]::name[])
  ) then
    raise exception 'Unreviewed booking foreign key; reset aborted';
  end if;
  -- Keep unrelated support records and financial/reconciliation history intact.
  if exists (select 1 from public.cook_support_requests where booking_id in (select id from reset_booking_ids))
    or exists (select 1 from public.cook_payout_visits where visit_id in (select id from reset_visit_ids))
    or exists (select 1 from public.historical_visit_reconciliations where visit_id in (select id from reset_visit_ids))
  then
    raise exception 'Booking-linked support or financial records require separate review';
  end if;
end;
$$;

alter table public.booking_occurrence_assignment_events disable trigger occurrence_assignment_events_immutable;
delete from public.booking_occurrence_assignment_events where occurrence_id in (select id from reset_occurrence_ids);
alter table public.booking_occurrence_assignment_events enable trigger occurrence_assignment_events_immutable;

alter table public.booking_quotes disable trigger booking_quotes_immutable;
delete from public.booking_quotes where booking_id in (select id from reset_booking_ids);
alter table public.booking_quotes enable trigger booking_quotes_immutable;

alter table public.booking_parent_change_events disable trigger booking_parent_change_events_immutable;
delete from public.booking_parent_change_events where booking_id in (select id from reset_booking_ids);
alter table public.booking_parent_change_events enable trigger booking_parent_change_events_immutable;

delete from public.recurring_occurrence_exception_audit where booking_id in (select id from reset_booking_ids);
delete from public.recurring_occurrence_exceptions where booking_id in (select id from reset_booking_ids);
delete from public.recurring_occurrence_revalidations where booking_id in (select id from reset_booking_ids);
delete from public.booking_occurrence_assignment_audit where booking_id in (select id from reset_booking_ids);
delete from public.booking_occurrence_assignments where booking_id in (select id from reset_booking_ids);
delete from public.booking_visits where id in (select id from reset_visit_ids);
delete from public.booking_occurrences where id in (select id from reset_occurrence_ids);
delete from public.customer_bookings where id in (select id from reset_booking_ids);

commit;
