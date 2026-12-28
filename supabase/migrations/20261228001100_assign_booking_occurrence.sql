begin;

create function public.assign_booking_occurrence(
  p_booking_id uuid, p_occurrence_id uuid, p_service_date date,
  p_cook_id uuid, p_admin_id uuid, p_reason text
)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  booking public.customer_bookings%rowtype;
  occurrence public.booking_occurrences%rowtype;
  saved_subject text := current_setting('request.jwt.claim.sub', true);
  saved_reason text := current_setting('rasoigo.occurrence_event_reason', true);
  eligible boolean;
begin
  if p_booking_id is null or p_occurrence_id is null or p_service_date is null
    or p_cook_id is null or p_admin_id is null or p_reason is null
    or char_length(btrim(p_reason)) not between 1 and 500
    or not exists (select 1 from auth.users where id = p_admin_id)
  then
    raise exception 'Invalid assignment details';
  end if;
  if current_setting('transaction_isolation') <> 'read committed' then
    raise exception 'Occurrence assignment requires read committed isolation';
  end if;

  select * into booking from public.customer_bookings
  where id = p_booking_id and status = 'confirmed' for update;
  if not found then
    raise exception 'Occurrence not found or booking unavailable';
  end if;
  select * into occurrence from public.booking_occurrences
  where id = p_occurrence_id and booking_id = p_booking_id
    and service_date = p_service_date for update;
  if not found then
    raise exception 'Occurrence not found or booking unavailable';
  end if;
  if occurrence.status <> 'planned' or occurrence.assigned_cook_id is not null then
    raise exception 'The occurrence is already assigned or unavailable';
  end if;
  if ((occurrence.service_date + occurrence.start_time) at time zone 'Asia/Kolkata')
    <= statement_timestamp() then
    raise exception 'Choose a future occurrence';
  end if;

  perform 1 from public.cook_profiles where id = p_cook_id for update;
  if not found then
    raise exception 'The selected cook is not eligible or available';
  end if;
  select exists (
    select 1 from public.find_available_cooks_for_occurrence(p_booking_id, p_occurrence_id)
    where id = p_cook_id
  ) into eligible;
  if not eligible then
    raise exception 'The selected cook is not eligible or available';
  end if;

  perform set_config('request.jwt.claim.sub', p_admin_id::text, true);
  perform set_config('rasoigo.occurrence_event_reason', btrim(p_reason), true);
  update public.booking_occurrences
  set assigned_cook_id = p_cook_id, status = 'scheduled'
  where id = p_occurrence_id;
  perform set_config('request.jwt.claim.sub', coalesce(saved_subject, ''), true);
  perform set_config('rasoigo.occurrence_event_reason', coalesce(saved_reason, ''), true);
end;
$$;
revoke all on function public.assign_booking_occurrence(uuid, uuid, date, uuid, uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function public.assign_booking_occurrence(uuid, uuid, date, uuid, uuid, text)
  to service_role;

comment on function public.assign_booking_occurrence(uuid, uuid, date, uuid, uuid, text) is
  'Service-role only; the server must authorize the administrator and supply their verified user ID. Parent legacy schedules remain independent conservative conflict inputs.';

commit;
