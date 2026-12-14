-- Allow up to two applications awaiting a decision at one time.
-- A slot is released when an application is reviewed (approved, rejected, or
-- returned for changes), or when its seven-day waiting window expires.
create index if not exists applications_active_limit_window_idx
  on public.applications (applicant_id, created_at)
  where status in ('pending', 'reviewing');

create or replace function public.enforce_two_applications_per_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  outstanding_application_count integer;
begin
  -- Serialize concurrent submissions from the same account so simultaneous
  -- requests cannot exceed the two-outstanding-application limit.
  perform pg_advisory_xact_lock(hashtextextended(new.applicant_id::text, 0));

  select count(*)
    into outstanding_application_count
  from public.applications
  where applicant_id = new.applicant_id
    and status in ('pending', 'reviewing')
    and created_at > now() - interval '7 days';

  if outstanding_application_count >= 2 then
    raise exception using
      errcode = 'P0001',
      message = 'application_limit_reached',
      detail = 'You may have up to two applications awaiting a decision at a time. A slot opens when an application is reviewed or seven days after submission, whichever happens first.';
  end if;

  return new;
end;
$$;
