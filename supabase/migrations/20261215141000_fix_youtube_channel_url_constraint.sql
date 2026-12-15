alter table public.youtube_channel_sources
  drop constraint if exists youtube_channel_sources_url_check;

alter table public.youtube_channel_sources
  add constraint youtube_channel_sources_url_check
  check (
    channel_url like 'https://youtube.com/%'
    or channel_url like 'https://www.youtube.com/%'
    or channel_url like 'https://m.youtube.com/%'
  );
