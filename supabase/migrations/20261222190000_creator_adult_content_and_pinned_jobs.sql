-- 18+ creator category: uploads remain private until explicit admin compliance review.
alter table public.photo_posts
  add column if not exists content_rating text not null default 'general',
  add column if not exists adult_compliance_verified boolean not null default false;
alter table public.photo_posts
  drop constraint if exists photo_posts_content_rating_check;
alter table public.photo_posts
  add constraint photo_posts_content_rating_check
  check (content_rating in ('general','adult_18'));

alter table public.creator_video_posts
  add column if not exists content_rating text not null default 'general',
  add column if not exists adult_compliance_verified boolean not null default false;
alter table public.creator_video_posts
  drop constraint if exists creator_video_posts_content_rating_check;
alter table public.creator_video_posts
  add constraint creator_video_posts_content_rating_check
  check (content_rating in ('general','adult_18'));

alter table public.jobs
  add column if not exists is_pinned boolean not null default false;
create index if not exists jobs_pinned_feed_idx
  on public.jobs(is_pinned desc, last_refreshed_at desc)
  where status='published';
create index if not exists creator_video_posts_rating_idx
  on public.creator_video_posts(content_rating,status,created_at desc);
create index if not exists photo_posts_rating_idx
  on public.photo_posts(content_rating,status,created_at desc);
