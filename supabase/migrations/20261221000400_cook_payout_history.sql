create table public.cook_payouts (
  id uuid primary key default gen_random_uuid(),
  cook_id uuid not null references auth.users (id) on delete restrict,
  amount numeric(12, 2) not null check (amount >= 0),
  period_label text not null check (char_length(btrim(period_label)) between 1 and 100),
  reference_note text check (
    reference_note is null or char_length(btrim(reference_note)) <= 500
  ),
  paid_at timestamptz not null default now(),
  recorded_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create index cook_payouts_cook_paid_idx
  on public.cook_payouts (cook_id, paid_at desc);

alter table public.cook_payouts enable row level security;
grant select on public.cook_payouts to authenticated;
grant insert, select on public.cook_payouts to service_role;

create policy "Cooks can view their own payouts"
  on public.cook_payouts for select
  to authenticated
  using ((select auth.uid()) = cook_id);
