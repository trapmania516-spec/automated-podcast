alter table public.ai_learning_videos
  drop constraint if exists ai_learning_videos_storage_path_check;

alter table public.ai_learning_videos
  add constraint ai_learning_videos_storage_path_check
  check (storage_path is null or storage_path ~ '^r2/(learning|featured)/[0-9a-f-]{36}\.(mp4|webm|mov)$');

alter table public.featured_videos
  add column if not exists library_video_id uuid references public.ai_learning_videos(id) on delete set null,
  add column if not exists file_type text,
  add column if not exists file_size bigint,
  add column if not exists thumbnail_path text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'featured_videos_file_type_check'
      and conrelid = 'public.featured_videos'::regclass
  ) then
    alter table public.featured_videos
      add constraint featured_videos_file_type_check
      check (file_type is null or file_type in ('video/mp4', 'video/webm', 'video/quicktime'));
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'featured_videos_file_size_check'
      and conrelid = 'public.featured_videos'::regclass
  ) then
    alter table public.featured_videos
      add constraint featured_videos_file_size_check
      check (file_size is null or file_size > 0);
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'featured_videos_thumbnail_path_check'
      and conrelid = 'public.featured_videos'::regclass
  ) then
    alter table public.featured_videos
      add constraint featured_videos_thumbnail_path_check
      check (thumbnail_path is null or thumbnail_path ~ '^r2/featured-thumbnails/[0-9a-f-]{36}\.jpg$');
  end if;
end $$;

create index if not exists featured_videos_library_video_id_idx
  on public.featured_videos (library_video_id);
