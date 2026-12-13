-- Support an explicit "Needs fixing" application review state.
alter table public.applications
  drop constraint if exists applications_status_check;
alter table public.applications
  add constraint applications_status_check
  check (status = any (array['pending'::text,'reviewing'::text,'approved'::text,'rejected'::text,'needs_fixing'::text]));
