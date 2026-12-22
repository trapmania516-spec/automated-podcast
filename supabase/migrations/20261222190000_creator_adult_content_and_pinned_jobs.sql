-- Pinned listings are managed independently from creator content.
alter table public.jobs
  add column if not exists is_pinned boolean not null default false;

create index if not exists jobs_pinned_feed_idx
  on public.jobs(is_pinned desc, last_refreshed_at desc)
  where status='published';
