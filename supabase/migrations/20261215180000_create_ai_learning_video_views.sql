create table if not exists public.ai_learning_video_views (
  video_id uuid not null references public.ai_learning_videos(id) on delete cascade,
  viewer_id uuid not null,
  view_day date not null default ((now() at time zone 'UTC')::date),
  viewed_at timestamptz not null default now(),
  primary key (video_id, viewer_id, view_day)
);

create index if not exists ai_learning_video_views_video_viewed_idx
  on public.ai_learning_video_views (video_id, viewed_at desc);

create index if not exists ai_learning_video_views_viewed_idx
  on public.ai_learning_video_views (viewed_at desc);

alter table public.ai_learning_video_views enable row level security;
revoke all on table public.ai_learning_video_views from public, anon, authenticated;
grant all on table public.ai_learning_video_views to service_role;

create or replace function public.admin_ai_learning_video_view_counts()
returns table (
  video_id uuid,
  view_count bigint,
  views_today bigint,
  views_last_7_days bigint
)
language sql
security invoker
set search_path = public
as $$
  with bounds as (
    select
      (date_trunc('day', now() at time zone 'Africa/Nairobi') at time zone 'Africa/Nairobi') as day_start,
      now() - interval '7 days' as week_start
  )
  select
    view.video_id,
    count(*)::bigint as view_count,
    count(*) filter (where view.viewed_at >= bounds.day_start)::bigint as views_today,
    count(*) filter (where view.viewed_at >= bounds.week_start)::bigint as views_last_7_days
  from public.ai_learning_video_views as view
  cross join bounds
  group by view.video_id;
$$;

revoke all on function public.admin_ai_learning_video_view_counts() from public, anon, authenticated;
grant execute on function public.admin_ai_learning_video_view_counts() to service_role;

comment on table public.ai_learning_video_views is
  'One qualified AI tutorial playback per anonymous browser, video, and UTC day. Events are recorded after 10 seconds of playback by the ai-learning-videos Edge Function.';
