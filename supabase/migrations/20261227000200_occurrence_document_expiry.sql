begin;

alter function public.find_available_cooks_internal(
  uuid, text, text, date, date, smallint[], time, time, uuid
) rename to find_available_cooks_before_occurrence_document_expiry;
revoke all on function public.find_available_cooks_before_occurrence_document_expiry(
  uuid, text, text, date, date, smallint[], time, time, uuid
) from public, anon, authenticated;

create function public.find_available_cooks_internal(
  p_address_id uuid, p_cuisine text, p_schedule_type text, p_service_date date,
  p_subscription_start_date date, p_weekdays smallint[], p_start_time time,
  p_end_time time, p_exclude_booking_id uuid
)
returns table (
  id uuid, display_name text, supported_cuisines text[], service_postal_codes text[],
  available_weekdays smallint[], available_from time, available_to time
)
language sql security definer set search_path = ''
as $$
  select available.*
  from public.find_available_cooks_before_occurrence_document_expiry(
    p_address_id, p_cuisine, p_schedule_type, p_service_date,
    p_subscription_start_date, p_weekdays, p_start_time, p_end_time, p_exclude_booking_id
  ) as available
  where not exists (
    select 1
    from generate_series(0, case when p_schedule_type = 'one_time' then 0 else 27 end) as offsets(day)
    cross join lateral (
      select case when p_schedule_type = 'one_time' then p_service_date
        else p_subscription_start_date + offsets.day end as service_date
    ) as occurrence
    where (p_schedule_type = 'one_time' or public.leave_matches_schedule(
      occurrence.service_date, p_schedule_type, p_service_date,
      p_subscription_start_date, p_weekdays
    ))
      and (
        select count(*) from public.cook_documents as document
        where document.cook_id = available.id and document.is_current
          and document.status = 'approved'
          and (document.expires_on is null or document.expires_on >= occurrence.service_date)
      ) <> 4
  );
$$;

revoke all on function public.find_available_cooks_internal(
  uuid, text, text, date, date, smallint[], time, time, uuid
) from public, anon, authenticated;

commit;
