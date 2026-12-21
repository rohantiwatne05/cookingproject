create table public.cook_support_requests (
  id uuid primary key default gen_random_uuid(),
  cook_id uuid not null references auth.users (id) on delete cascade,
  booking_id uuid references public.customer_bookings (id) on delete set null,
  category text not null check (
    category in ('schedule', 'address', 'payment', 'replacement', 'safety', 'other')
  ),
  message text not null check (char_length(btrim(message)) between 10 and 1000),
  status text not null default 'open' check (status in ('open', 'in_review', 'resolved')),
  admin_note text check (
    admin_note is null or char_length(btrim(admin_note)) <= 1000
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index cook_support_requests_cook_created_idx
  on public.cook_support_requests (cook_id, created_at desc);
create index cook_support_requests_status_created_idx
  on public.cook_support_requests (status, created_at);

alter table public.cook_support_requests enable row level security;
grant select, insert on public.cook_support_requests to authenticated;
grant select, update on public.cook_support_requests to service_role;

create policy "Cooks can view their support requests"
  on public.cook_support_requests for select
  to authenticated
  using ((select auth.uid()) = cook_id);

create policy "Cooks can create support requests"
  on public.cook_support_requests for insert
  to authenticated
  with check (
    (select auth.uid()) = cook_id
    and (
      booking_id is null
      or exists (
        select 1
        from public.customer_bookings as booking
        where booking.id = booking_id
          and booking.cook_id = (select auth.uid())
      )
    )
  );

create function public.touch_cook_support_request()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger on_cook_support_request_updated
  before update on public.cook_support_requests
  for each row execute function public.touch_cook_support_request();

revoke all on function public.touch_cook_support_request()
  from public, anon, authenticated;
