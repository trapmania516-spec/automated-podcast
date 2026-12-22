-- Creator videos share the existing photo rewards programme, wallet and M-Pesa payout flow.
create table if not exists public.creator_video_posts (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 3 and 120),
  caption text not null default '' check (char_length(caption) <= 240),
  storage_path text not null unique check (storage_path ~ '^creator/[0-9a-f-]{36}/[0-9a-f-]{36}\.(mp4|webm)$'),
  mime_type text not null check (mime_type in ('video/mp4','video/webm')),
  file_size bigint not null check (file_size between 100 and 41943040),
  duration_seconds numeric(8,2) not null check (duration_seconds > 0 and duration_seconds <= 60),
  status text not null default 'pending' check (status in ('pending','approved','rejected','removed')),
  total_views bigint not null default 0 check (total_views >= 0),
  rewarded_views bigint not null default 0 check (rewarded_views >= 0),
  moderation_note text not null default '' check (char_length(moderation_note) <= 500),
  created_at timestamptz not null default now(),
  moderated_at timestamptz,
  terms_accepted_at timestamptz not null default now()
);

create table if not exists public.creator_video_views (
  id uuid primary key default gen_random_uuid(),
  video_id uuid not null references public.creator_video_posts(id) on delete cascade,
  creator_id uuid not null references auth.users(id) on delete cascade,
  viewer_hash text not null check (viewer_hash ~ '^[0-9a-f]{64}$'),
  view_day date not null,
  viewed_at timestamptz not null default now(),
  reward_kes numeric(12,2) not null default 0 check (reward_kes >= 0),
  constraint creator_video_views_daily_unique unique (video_id, viewer_hash, view_day)
);

alter table public.photo_wallet_ledger
  add column if not exists video_id uuid references public.creator_video_posts(id) on delete set null,
  add column if not exists video_view_id uuid references public.creator_video_views(id) on delete set null;

create index if not exists creator_video_posts_public_feed_idx
  on public.creator_video_posts(status, created_at desc);
create index if not exists creator_video_posts_creator_idx
  on public.creator_video_posts(creator_id, created_at desc);
create index if not exists creator_video_views_creator_idx
  on public.creator_video_views(creator_id, viewed_at desc);
create index if not exists photo_wallet_ledger_video_idx
  on public.photo_wallet_ledger(video_id) where video_id is not null;

alter table public.creator_video_posts enable row level security;
alter table public.creator_video_views enable row level security;

drop policy if exists "Public can read approved creator videos and creators can read their own"
  on public.creator_video_posts;
create policy "Public can read approved creator videos and creators can read their own"
  on public.creator_video_posts for select
  to anon, authenticated
  using (
    status = 'approved'
    or creator_id = (select auth.uid())
  );

revoke all on public.creator_video_posts, public.creator_video_views from public, anon, authenticated;
grant select on public.creator_video_posts to anon, authenticated;
grant all on public.creator_video_posts, public.creator_video_views to service_role;

create or replace function public.creator_video_record_eligible_view(
  p_video_id uuid,
  p_viewer_hash text,
  p_viewer_user_id uuid,
  p_view_day date
)
returns jsonb
language plpgsql
security invoker
set search_path = pg_catalog, public
as $function$
declare
  v_creator uuid;
  v_view_id uuid;
  v_enabled boolean := false;
  v_funded numeric(14,2) := 0;
  v_rate numeric(12,2) := 1;
begin
  if p_viewer_hash !~ '^[0-9a-f]{64}$' or p_view_day is null then
    return jsonb_build_object('counted', false, 'reason', 'invalid');
  end if;

  select creator_id into v_creator
  from public.creator_video_posts
  where id = p_video_id and status = 'approved';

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

  insert into public.creator_video_views (video_id, creator_id, viewer_hash, view_day)
  values (p_video_id, v_creator, p_viewer_hash, p_view_day)
  on conflict (video_id, viewer_hash, view_day) do nothing
  returning id into v_view_id;

  if v_view_id is null then
    return jsonb_build_object('counted', false, 'reason', 'duplicate');
  end if;

  update public.creator_video_posts
  set total_views = total_views + 1
  where id = p_video_id;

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
      user_id, entry_type, amount_kes, video_id, video_view_id, note
    ) values (
      v_creator, 'view_reward', v_rate, p_video_id, v_view_id,
      'Verified creator video view reward'
    );

    update public.creator_video_views
    set reward_kes = v_rate
    where id = v_view_id;

    update public.creator_video_posts
    set rewarded_views = rewarded_views + 1
    where id = p_video_id;

    return jsonb_build_object('counted', true, 'rewarded', true, 'amount_kes', v_rate);
  end if;

  return jsonb_build_object('counted', true, 'rewarded', false, 'amount_kes', 0);
end;
$function$;

revoke all on function public.creator_video_record_eligible_view(uuid,text,uuid,date)
  from public, anon, authenticated;
grant execute on function public.creator_video_record_eligible_view(uuid,text,uuid,date)
  to service_role;

create index if not exists photo_wallet_ledger_video_view_idx
  on public.photo_wallet_ledger(video_view_id) where video_view_id is not null;

drop policy if exists "Creator video view records are server-only" on public.creator_video_views;
create policy "Creator video view records are server-only"
on public.creator_video_views
for all
to anon, authenticated
using (false)
with check (false);
