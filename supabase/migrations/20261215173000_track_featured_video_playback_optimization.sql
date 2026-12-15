alter table public.featured_videos
  add column if not exists playback_optimized boolean not null default false;

comment on column public.featured_videos.playback_optimized
  is 'True when the featured video has been normalized for browser playback and MP4 fast-start.';
