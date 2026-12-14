-- Workwell database schema for Supabase
-- Public Data API grants are explicit because new public tables are no longer auto-exposed.
create extension if not exists pgcrypto;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema public to anon, authenticated;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  role text not null default 'job_seeker' check (role in ('job_seeker', 'employer')),
  company_name text,
  created_at timestamptz not null default now()
);

create table if not exists public.jobs (
  id uuid primary key default gen_random_uuid(),
  employer_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 2 and 90),
  company text not null check (char_length(company) between 2 and 90),
  location text not null check (char_length(location) between 2 and 120),
  is_remote boolean not null default false,
  employment_type text not null check (employment_type in ('Full-time', 'Part-time', 'Contract')),
  category text not null,
  currency text not null default 'KES' check (currency in ('KES', 'USD', 'GBP', 'EUR')),
  salary_min numeric(14,2) check (salary_min is null or salary_min >= 0),
  salary_max numeric(14,2) check (salary_max is null or salary_max >= 0),
  summary text not null check (char_length(summary) between 10 and 220),
  responsibilities text[] not null default '{}',
  requirements text[] not null default '{}',
  company_info text not null default '',
  status text not null default 'published' check (status in ('published', 'closed')),
  created_at timestamptz not null default now(),
  constraint jobs_salary_range_valid check (salary_min is null or salary_max is null or salary_max >= salary_min)
);

create table if not exists public.applications (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs(id) on delete cascade,
  applicant_id uuid not null references public.profiles(id) on delete cascade,
  applicant_name text not null check (char_length(applicant_name) between 2 and 90),
  applicant_email text not null,
  portfolio_url text,
  message text not null check (char_length(message) between 10 and 1500),
  status text not null default 'submitted' check (status in ('submitted', 'reviewing', 'shortlisted', 'rejected')),
  created_at timestamptz not null default now(),
  unique (job_id, applicant_id)
);

create index if not exists jobs_public_feed_idx on public.jobs(status, created_at desc);
create index if not exists jobs_employer_idx on public.jobs(employer_id, created_at desc);
create index if not exists applications_applicant_idx on public.applications(applicant_id, created_at desc);
create index if not exists applications_job_idx on public.applications(job_id, created_at desc);

create or replace function private.prevent_profile_role_change()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.role <> old.role then
    raise exception 'Account type cannot be changed after registration.';
  end if;
  return new;
end;
$$;

drop trigger if exists prevent_profile_role_change_trigger on public.profiles;
create trigger prevent_profile_role_change_trigger
before update on public.profiles
for each row execute function private.prevent_profile_role_change();

drop function if exists public.prevent_profile_role_change();

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  requested_role text;
begin
  requested_role := coalesce(new.raw_user_meta_data ->> 'role', 'job_seeker');
  if requested_role not in ('job_seeker', 'employer') then
    requested_role := 'job_seeker';
  end if;

  insert into public.profiles (id, full_name, role, company_name)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), 'Workwell member'),
    requested_role,
    nullif(trim(new.raw_user_meta_data ->> 'company_name'), '')
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function private.handle_new_user();

drop function if exists public.handle_new_user();
revoke all on function private.handle_new_user() from public, anon, authenticated;
revoke all on function private.prevent_profile_role_change() from public, anon, authenticated;

alter table public.profiles enable row level security;
alter table public.jobs enable row level security;
alter table public.applications enable row level security;

drop policy if exists "Profiles are publicly readable" on public.profiles;
drop policy if exists "Members can view their own profile" on public.profiles;
create policy "Members can view their own profile"
on public.profiles for select
to authenticated
using (id = (select auth.uid()));

drop policy if exists "Members can update their own profile" on public.profiles;
create policy "Members can update their own profile"
on public.profiles for update
to authenticated
using (id = (select auth.uid()))
with check (id = (select auth.uid()));

drop policy if exists "Published jobs are public" on public.jobs;
drop policy if exists "Employers can view all their own jobs" on public.jobs;
drop policy if exists "Public jobs and employer-owned jobs are visible" on public.jobs;
create policy "Public jobs and employer-owned jobs are visible"
on public.jobs for select
to anon, authenticated
using (
  status = 'published'
  or (employer_id = (select auth.uid()) and (select auth.uid()) is not null)
);

drop policy if exists "Employers can publish their own jobs" on public.jobs;
create policy "Employers can publish their own jobs"
on public.jobs for insert
to authenticated
with check (
  employer_id = (select auth.uid())
  and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'employer')
);

drop policy if exists "Employers can update their own jobs" on public.jobs;
create policy "Employers can update their own jobs"
on public.jobs for update
to authenticated
using (
  employer_id = (select auth.uid())
  and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'employer')
)
with check (
  employer_id = (select auth.uid())
  and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'employer')
);

drop policy if exists "Employers can delete their own jobs" on public.jobs;
create policy "Employers can delete their own jobs"
on public.jobs for delete
to authenticated
using (
  employer_id = (select auth.uid())
  and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'employer')
);

drop policy if exists "Applicants and job owners can read applications" on public.applications;
create policy "Applicants and job owners can read applications"
on public.applications for select
to authenticated
using (
  applicant_id = (select auth.uid())
  or exists (select 1 from public.jobs j where j.id = job_id and j.employer_id = (select auth.uid()))
);

drop policy if exists "Job seekers can apply to published jobs" on public.applications;
create policy "Job seekers can apply to published jobs"
on public.applications for insert
to authenticated
with check (
  applicant_id = (select auth.uid())
  and lower(applicant_email) = lower(((select auth.jwt()) ->> 'email'))
  and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'job_seeker')
  and exists (select 1 from public.jobs j where j.id = job_id and j.status = 'published')
);

drop policy if exists "Employers can update application status" on public.applications;
create policy "Employers can update application status"
on public.applications for update
to authenticated
using (
  exists (select 1 from public.jobs j where j.id = job_id and j.employer_id = (select auth.uid()))
)
with check (
  exists (select 1 from public.jobs j where j.id = job_id and j.employer_id = (select auth.uid()))
);

-- Explicit least-privilege table grants are required for the Supabase Data API.
-- Remove any inherited/default privileges first; RLS remains the row-level authorization layer.
revoke all on public.profiles, public.jobs, public.applications from PUBLIC, anon, authenticated;
-- Limit employers to changing only the application status field.
grant update (status) on public.applications to authenticated;

grant select on public.profiles to authenticated;
grant update (full_name, company_name) on public.profiles to authenticated;
grant select on public.jobs to anon, authenticated;
grant insert, update, delete on public.jobs to authenticated;
grant select, insert on public.applications to authenticated;

-- Allow up to two applications awaiting a decision at one time.
-- A slot is released when an application is reviewed or after seven days.
create index if not exists applications_applicant_id_limit_idx
  on public.applications (applicant_id);
create index if not exists applications_active_limit_window_idx
  on public.applications (applicant_id, created_at)
  where status in ('pending', 'reviewing');

create or replace function public.enforce_two_applications_per_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $
declare
  outstanding_application_count integer;
begin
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
$;

drop trigger if exists applications_two_per_user_limit on public.applications;

create trigger applications_two_per_user_limit
before insert on public.applications
for each row
execute function public.enforce_two_applications_per_user();

-- Only the trigger should invoke this SECURITY DEFINER function.
revoke execute on function public.enforce_two_applications_per_user() from public, anon, authenticated;
