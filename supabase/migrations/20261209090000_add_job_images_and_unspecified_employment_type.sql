alter table public.jobs
  add column if not exists image_url text;

alter table public.jobs
  drop constraint if exists jobs_image_url_check;

alter table public.jobs
  add constraint jobs_image_url_check
  check (image_url is null or image_url ~* '^https?://');

alter table public.jobs
  drop constraint if exists jobs_employment_type_check;

alter table public.jobs
  add constraint jobs_employment_type_check
  check (employment_type = any (array['Full-time'::text, 'Part-time'::text, 'Contract'::text, 'To be confirmed'::text]));
