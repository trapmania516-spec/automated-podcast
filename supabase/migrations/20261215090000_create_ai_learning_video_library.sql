create table if not exists public.ai_learning_videos (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 3 and 140),
  description text not null default '' check (char_length(description) <= 4000),
  category text not null default 'AI Money' check (char_length(category) between 2 and 60),
  storage_path text not null unique check (storage_path ~ '^r2/learning/[0-9a-f-]{36}\.(mp4|webm|mov)$'),
  file_type text not null check (file_type in ('video/mp4', 'video/webm', 'video/quicktime')),
  file_size bigint not null check (file_size > 0),
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.ai_learning_videos enable row level security;
revoke all on table public.ai_learning_videos from anon, authenticated;
grant all on table public.ai_learning_videos to service_role;

create index if not exists ai_learning_videos_published_created_idx
  on public.ai_learning_videos (is_published, created_at desc);
create index if not exists ai_learning_videos_category_published_idx
  on public.ai_learning_videos (category, is_published, created_at desc);
