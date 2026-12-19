create table if not exists public.photo_earn_program (
  id boolean primary key default true check (id is true),
  reward_per_view_kes numeric(12,2) not null default 1.00 check (reward_per_view_kes > 0),
  funded_balance_kes numeric(14,2) not null default 0.00 check (funded_balance_kes >= 0),
  rewards_enabled boolean not null default false,
  minimum_payout_kes numeric(12,2) not null default 100.00 check (minimum_payout_kes >= 1),
  updated_at timestamptz not null default now()
);
insert into public.photo_earn_program (id) values (true) on conflict (id) do nothing;

create table if not exists public.photo_posts (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references auth.users(id) on delete cascade,
  caption text not null default '' check (char_length(caption) <= 240),
  storage_path text not null unique,
  status text not null default 'pending' check (status in ('pending','approved','rejected','removed')),
  total_views bigint not null default 0 check (total_views >= 0),
  rewarded_views bigint not null default 0 check (rewarded_views >= 0),
  moderation_note text not null default '' check (char_length(moderation_note) <= 500),
  created_at timestamptz not null default now(),
  moderated_at timestamptz,
  terms_accepted_at timestamptz not null default now()
);
create index if not exists photo_posts_public_feed_idx
  on public.photo_posts (created_at desc) where status = 'approved';
create index if not exists photo_posts_creator_idx
  on public.photo_posts (creator_id, created_at desc);

create table if not exists public.photo_creator_viewers (
  creator_id uuid not null references auth.users(id) on delete cascade,
  viewer_hash text not null check (viewer_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  primary key (creator_id, viewer_hash)
);

create table if not exists public.photo_views (
  id uuid primary key default gen_random_uuid(),
  photo_id uuid not null references public.photo_posts(id) on delete cascade,
  creator_id uuid not null references auth.users(id) on delete cascade,
  viewer_hash text not null check (viewer_hash ~ '^[0-9a-f]{64}$'),
  view_day date not null,
  viewed_at timestamptz not null default now(),
  reward_kes numeric(12,2) not null default 0 check (reward_kes >= 0),
  unique (photo_id, viewer_hash, view_day)
);
create index if not exists photo_views_creator_day_idx
  on public.photo_views (creator_id, view_day desc);

create table if not exists public.photo_wallets (
  user_id uuid primary key references auth.users(id) on delete cascade,
  available_balance_kes numeric(14,2) not null default 0 check (available_balance_kes >= 0),
  lifetime_earned_kes numeric(14,2) not null default 0 check (lifetime_earned_kes >= 0),
  lifetime_paid_kes numeric(14,2) not null default 0 check (lifetime_paid_kes >= 0),
  updated_at timestamptz not null default now()
);

create table if not exists public.photo_payout_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  amount_kes numeric(12,2) not null check (amount_kes >= 100),
  mpesa_phone text not null check (mpesa_phone ~ '^((\\+254|254|0)?7[0-9]{8}|(\\+254|254|0)?1[0-9]{8})$'),
  status text not null default 'requested' check (status in ('requested','processing','paid','rejected')),
  transaction_reference text,
  admin_note text not null default '' check (char_length(admin_note) <= 500),
  requested_at timestamptz not null default now(),
  processed_at timestamptz
);
create index if not exists photo_payout_requests_queue_idx
  on public.photo_payout_requests (status, requested_at desc);
create index if not exists photo_payout_requests_user_idx
  on public.photo_payout_requests (user_id, requested_at desc);

create table if not exists public.photo_wallet_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  entry_type text not null check (entry_type in ('view_reward','payout_reserved','payout_refund','admin_adjustment')),
  amount_kes numeric(12,2) not null check (amount_kes <> 0),
  photo_id uuid references public.photo_posts(id) on delete set null,
  view_id uuid references public.photo_views(id) on delete set null,
  payout_id uuid references public.photo_payout_requests(id) on delete set null,
  note text not null default '' check (char_length(note) <= 300),
  created_at timestamptz not null default now()
);
create unique index if not exists photo_wallet_ledger_view_reward_uq
  on public.photo_wallet_ledger (view_id) where entry_type = 'view_reward';
create unique index if not exists photo_wallet_ledger_payout_reserve_uq
  on public.photo_wallet_ledger (payout_id) where entry_type = 'payout_reserved';
create unique index if not exists photo_wallet_ledger_payout_refund_uq
  on public.photo_wallet_ledger (payout_id) where entry_type = 'payout_refund';
create index if not exists photo_wallet_ledger_user_idx
  on public.photo_wallet_ledger (user_id, created_at desc);

create table if not exists public.photo_earn_funding_events (
  id uuid primary key default gen_random_uuid(),
  amount_kes numeric(14,2) not null check (amount_kes > 0),
  funding_reference text not null check (char_length(btrim(funding_reference)) between 3 and 120),
  admin_username text not null default 'admin',
  created_at timestamptz not null default now()
);

alter table public.photo_earn_program enable row level security;
alter table public.photo_posts enable row level security;
alter table public.photo_creator_viewers enable row level security;
alter table public.photo_views enable row level security;
alter table public.photo_wallets enable row level security;
alter table public.photo_payout_requests enable row level security;
alter table public.photo_wallet_ledger enable row level security;
alter table public.photo_earn_funding_events enable row level security;

drop policy if exists "Public can read approved photos and creators can read their own" on public.photo_posts;
create policy "Public can read approved photos and creators can read their own"
  on public.photo_posts for select to anon, authenticated
  using (status = 'approved' or creator_id = (select auth.uid()));

drop policy if exists "Members can read their photo wallet" on public.photo_wallets;
create policy "Members can read their photo wallet"
  on public.photo_wallets for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Members can read their photo wallet ledger" on public.photo_wallet_ledger;
create policy "Members can read their photo wallet ledger" 
  on public.photo_wallet_ledger for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Members can read their photo payout requests" on public.photo_payout_requests;
create policy "Members can read their photo payout requests"
  on public.photo_payout_requests for select to authenticated
  using (user_id = (select auth.uid()));

grant select on public.photo_posts to anon, authenticated;
grant select on public.photo_wallets, public.photo_wallet_ledger, public.photo_payout_requests to authenticated;
revoke insert, update, delete on public.photo_posts, public.photo_creator_viewers, public.photo_views,
  public.photo_wallets, public.photo_payout_requests, public.photo_wallet_ledger,
  public.photo_earn_program, public.photo_earn_funding_events
  from anon, authenticated;

create or replace function public.photo_record_eligible_view(
  p_photo_id uuid,
  p_viewer_hash text,
  p_viewer_user_id uuid,
  p_view_day date
) returns jsonb
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_creator uuid;
  v_view_id uuid;
  v_reward numeric(12,2) := 0;
  v_enabled boolean := false;
  v_funded numeric(14,2) := 0;
  v_rate numeric(12,2) := 1;
begin
  if p_viewer_hash !~ '^[0-9a-f]{64}$' or p_view_day is null then
    return jsonb_build_object('counted', false, 'reason', 'invalid');
  end if;

  select creator_id into v_creator
  from public.photo_posts
  where id = p_photo_id and status = 'approved';

  if v_creator is null then
    return jsonb_build_object('counted', false, 'reason', 'not_available');
  end if;

  if (p_viewer_user_id is not null and p_viewer_user_id = v_creator)
     or exists (
       select 1 from public.photo_creator_viewers
       where creator_id = v_creator and viewer_hash = p_viewer_hash
     ) then
    return jsonb_build_object('counted', false, 'reason', 'creator_view');
  end if;

  insert into public.photo_views (photo_id, creator_id, viewer_hash, view_day)
  values (p_photo_id, v_creator, p_viewer_hash, p_view_day)
  on conflict (photo_id, viewer_hash, view_day) do nothing
  returning id into v_view_id;

  if v_view_id is null then
    return jsonb_build_object('counted', false, 'reason', 'duplicate');
  end if;

  update public.photo_posts
  set total_views = total_views + 1
  where id = p_photo_id;

  select rewards_enabled, funded_balance_kes, reward_per_view_kes
  into v_enabled, v_funded, v_rate
  from public.photo_earn_program
  where id is true
  for update;

  if coalesce(v_enabled, false) and coalesce(v_funded, 0) >= coalesce(v_rate, 1) then
    update public.photo_earn_program
    set funded_balance_kes = funded_balance_kes - v_rate,
        updated_at = now()
    where id is true;

    insert into public.photo_wallets (user_id)
    values (v_creator)
    on conflict (user_id) do nothing;

    update public.photo_wallets
    set available_balance_kes = available_balance_kes + v_rate,
        lifetime_earned_kes = lifetime_earned_kes + v_rate,
        updated_at = now()
    where user_id = v_creator;

    insert into public.photo_wallet_ledger (
      user_id, entry_type, amount_kes, photo_id, view_id, note
    ) values (
      v_creator, 'view_reward', v_rate, p_photo_id, v_view_id, 'Verified photo view reward'
    );

    update public.photo_views set reward_kes = v_rate where id = v_view_id;
    update public.photo_posts set rewarded_views = rewarded_views + 1 where id = p_photo_id;
    return jsonb_build_object('counted', true, 'rewarded', true, 'amount_kes', v_rate);
  end if;

  return jsonb_build_object('counted', true, 'rewarded', false, 'amount_kes', 0);
end;
$$;

create or replace function public.photo_add_funding(
  p_amount_kes numeric,
  p_reference text,
  p_admin_username text default 'admin'
) returns jsonb
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
begin
  if p_amount_kes is null or p_amount_kes <= 0 or p_amount_kes > 100000000 then
    raise exception 'Funding amount must be greater than zero and within the allowed limit.';
  end if;
  if char_length(btrim(coalesce(p_reference, ''))) < 3 or char_length(btrim(p_reference)) > 120 then
    raise exception 'Enter a funding reference between 3 and 120 characters.';
  end if;
  update public.photo_earn_program
  set funded_balance_kes = funded_balance_kes + p_amount_kes,
      updated_at = now()
  where id is true;
  insert into public.photo_earn_funding_events (amount_kes, funding_reference, admin_username)
  values (p_amount_kes, btrim(p_reference), coalesce(nullif(btrim(p_admin_username), ''), 'admin'));
  return jsonb_build_object('success', true);
end;
$$;

create or replace function public.photo_request_payout(
  p_user_id uuid,
  p_amount_kes numeric,
  p_mpesa_phone text
) returns jsonb
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_balance numeric(14,2);
  v_min numeric(12,2);
  v_request_id uuid;
begin
  if p_amount_kes is null or p_amount_kes < 100 then
    raise exception 'The minimum M-Pesa withdrawal is KSh 100.';
  end if;
  if p_mpesa_phone !~ '^((\\+254|254|0)?7[0-9]{8}|(\\+254|254|0)?1[0-9]{8})$' then
    raise exception 'Enter a valid Kenyan M-Pesa phone number.';
  end if;
  select minimum_payout_kes into v_min from public.photo_earn_program where id is true;
  if p_amount_kes < coalesce(v_min, 100) then
    raise exception 'Your withdrawal is below the current minimum.';
  end if;

  insert into public.photo_wallets (user_id) values (p_user_id) on conflict (user_id) do nothing;
  select available_balance_kes into v_balance
  from public.photo_wallets where user_id = p_user_id for update;
  if coalesce(v_balance, 0) < p_amount_kes then
    raise exception 'Your available photo earnings are not enough for this withdrawal.';
  end if;

  update public.photo_wallets
  set available_balance_kes = available_balance_kes - p_amount_kes,
      updated_at = now()
  where user_id = p_user_id;
  insert into public.photo_payout_requests (user_id, amount_kes, mpesa_phone)
  values (p_user_id, p_amount_kes, p_mpesa_phone)
  returning id into v_request_id;
  insert into public.photo_wallet_ledger (
    user_id, entry_type, amount_kes, payout_id, note
  ) values (
    p_user_id, 'payout_reserved', -p_amount_kes, v_request_id, 'M-Pesa payout request'
  );
  return jsonb_build_object('success', true, 'payout_id', v_request_id, 'amount_kes', p_amount_kes);
end;
$$;

create or replace function public.photo_finish_payout(
  p_payout_id uuid,
  p_result text,
  p_transaction_reference text default null,
  p_admin_note text default ''
) returns jsonb
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_request public.photo_payout_requests%rowtype;
begin
  if p_result not in ('paid', 'rejected', 'processing') then
    raise exception 'Invalid payout result.';
  end if;
  select * into v_request
  from public.photo_payout_requests
  where id = p_payout_id for update;
  if not found then
    raise exception 'Payout request not found.';
  end if;
  if v_request.status in ('paid', 'rejected') then
    raise exception 'This payout request has already been completed.';
  end if;
  if p_result = 'rejected' then
    update public.photo_wallets
    set available_balance_kes = available_balance_kes + v_request.amount_kes,
        updated_at = now()
    where user_id = v_request.user_id;
    insert into public.photo_wallet_ledger (
      user_id, entry_type, amount_kes, payout_id, note
    ) values (
      v_request.user_id, 'payout_refund', v_request.amount_kes, p_payout_id,
      coalesce(nullif(btrim(p_admin_note), ''), 'Payout request rejected; funds returned to wallet')
    );
  elsif p_result = 'paid' then
    update public.photo_wallets
    set lifetime_paid_kes = lifetime_paid_kes + v_request.amount_kes,
        updated_at = now()
    where user_id = v_request.user_id;
  end if;
  update public.photo_payout_requests
  set status = p_result,
      transaction_reference = nullif(btrim(coalesce(p_transaction_reference, '')), ''),
      admin_note = left(coalesce(p_admin_note, ''), 500),
      processed_at = case when p_result in ('paid', 'rejected') then now() else null end
  where id = p_payout_id;
  return jsonb_build_object('success', true, 'status', p_result);
end;
$$;

revoke all on function public.photo_record_eligible_view(uuid,text,uuid,date) from public, anon, authenticated;
revoke all on function public.photo_add_funding(numeric,text,text) from public, anon, authenticated;
revoke all on function public.photo_request_payout(uuid,numeric,text) from public, anon, authenticated;
revoke all on function public.photo_finish_payout(uuid,text,text,text) from public, anon, authenticated;
grant execute on function public.photo_record_eligible_view(uuid,text,uuid,date) to service_role;
grant execute on function public.photo_add_funding(numeric,text,text) to service_role;
grant execute on function public.photo_request_payout(uuid,numeric,text) to service_role;
grant execute on function public.photo_finish_payout(uuid,text,text,text) to service_role;
