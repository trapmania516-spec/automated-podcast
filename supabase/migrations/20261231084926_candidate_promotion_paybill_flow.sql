create table if not exists public.candidate_promotion_settings (
  id text primary key default 'default' check (id = 'default'),
  price_kes integer not null default 500 check (price_kes = 500),
  paybill text,
  account_reference text not null default 'TALENT',
  updated_at timestamptz not null default now()
);

insert into public.candidate_promotion_settings (id, price_kes, account_reference)
values ('default', 500, 'TALENT')
on conflict (id) do nothing;

create table if not exists public.candidate_promotions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  display_name text not null,
  role_sought text not null,
  skills text[] not null default '{}',
  experience_summary text not null,
  location text not null,
  employment_type text not null default 'Any suitable work',
  bio text not null,
  public_contact_url text,
  public_phone text,
  show_phone boolean not null default false,
  payment_code text unique,
  payment_phone text,
  payment_status text not null default 'pending' check (payment_status in ('pending','verified','rejected')),
  status text not null default 'pending_payment' check (status in ('pending_payment','live','paused','rejected')),
  paid_amount_kes integer,
  paid_at timestamptz,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists candidate_promotions_public_live_idx
  on public.candidate_promotions (status, payment_status, created_at desc);
create index if not exists candidate_promotions_payment_code_idx
  on public.candidate_promotions (payment_code) where payment_code is not null;

create table if not exists public.candidate_promotion_receipts (
  transaction_code text primary key,
  shortcode text not null,
  amount_kes numeric not null,
  bill_reference text,
  transaction_time text,
  received_at timestamptz not null default now(),
  matched_at timestamptz,
  promotion_id uuid references public.candidate_promotions(id) on delete set null
);

alter table public.candidate_promotion_settings enable row level security;
alter table public.candidate_promotions enable row level security;
alter table public.candidate_promotion_receipts enable row level security;

revoke all on public.candidate_promotion_settings from anon, authenticated;
revoke all on public.candidate_promotions from anon, authenticated;
revoke all on public.candidate_promotion_receipts from anon, authenticated;

grant all on public.candidate_promotion_settings to service_role;
grant all on public.candidate_promotions to service_role;
grant all on public.candidate_promotion_receipts to service_role;
