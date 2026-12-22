-- Remove the adult-content category extension; keep standard creator photos/videos unchanged.
alter table public.photo_posts
  drop constraint if exists photo_posts_content_rating_check,
  drop column if exists content_rating,
  drop column if exists adult_compliance_verified;

alter table public.creator_video_posts
  drop constraint if exists creator_video_posts_content_rating_check,
  drop column if exists content_rating,
  drop column if exists adult_compliance_verified;

drop index if exists public.creator_video_posts_rating_idx;
drop index if exists public.photo_posts_rating_idx;

-- The is_pinned job flag is intentionally retained for the separate pinned-job feature.
