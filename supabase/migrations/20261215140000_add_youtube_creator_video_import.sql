alter table public.ai_learning_videos
  add column if not exists source_platform text,
  add column if not exists source_video_id text,
  add column if not exists source_channel_id text,
  add column if not exists source_channel_name text,
  add column if not exists source_video_url text;

alter table public.ai_learning_videos
  drop constraint if exists ai_learning_videos_source_platform_check;
alter table public.ai_learning_videos
  add constraint ai_learning_videos_source_platform_check
  check (source_platform is null or source_platform = 'youtube');

create unique index if not exists ai_learning_videos_youtube_source_unique
  on public.ai_learning_videos (source_platform, source_video_id)
  where source_platform is not null and source_video_id is not null;

create table if not exists public.youtube_channel_sources (
  id uuid primary key default gen_random_uuid(),
  channel_url text not null unique,
  channel_id text,
  channel_name text,
  category text not null default 'AI Side Hustles'
    check (char_length(category) between 2 and 60),
  is_active boolean not null default true,
  initial_import_complete boolean not null default false,
  last_checked_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint youtube_channel_sources_url_check
    check (channel_url ~* '^https://(www\\.)?(youtube\\.com|m\\.youtube\\.com)/')
);

alter table public.youtube_channel_sources enable row level security;
revoke all on table public.youtube_channel_sources from anon, authenticated;
grant all on table public.youtube_channel_sources to service_role;

create index if not exists youtube_channel_sources_active_created_idx
  on public.youtube_channel_sources (is_active, created_at);
