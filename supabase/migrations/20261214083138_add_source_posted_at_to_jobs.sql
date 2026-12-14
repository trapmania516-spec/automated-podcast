alter table public.jobs
  add column if not exists source_posted_at date;

update public.jobs
set source_posted_at =
  substring(company_info from 'Original source publication date: ([0-9]{4}-[0-9]{2}-[0-9]{2})')::date
where source_posted_at is null
  and source_url is not null
  and company_info ~ 'Original source publication date: [0-9]{4}-[0-9]{2}-[0-9]{2}';

create index if not exists jobs_country_source_posted_at_idx
  on public.jobs (country_code, source_posted_at desc)
  where status = 'published' and source_posted_at is not null;
