-- Production migration 20261209072857: applicant-only Workwell flow.
alter table public.jobs alter column employer_id drop not null,
 add column if not exists source_type text not null default 'manual' check(source_type in ('manual','ai_assisted')),
 add column if not exists source_url text check(source_url is null or source_url ~* '^https?://');
alter table public.applications add column if not exists screening_answers jsonb not null default '{}'::jsonb check(jsonb_typeof(screening_answers)='object'),
 add column if not exists decision_message text check(decision_message is null or char_length(decision_message)<=1200),
 add column if not exists reviewed_at timestamptz;
update public.applications set status=case when status in ('submitted','pending') then 'pending' when status in ('shortlisted','approved') then 'approved' when status in ('reviewing','rejected') then status else 'pending' end;
alter table public.applications alter column status set default 'pending';
alter table public.applications drop constraint if exists applications_status_check;
alter table public.applications add constraint applications_status_check check(status in ('pending','reviewing','approved','rejected'));
create or replace function private.handle_new_user() returns trigger language plpgsql security definer set search_path='' as $$
begin insert into public.profiles(id,full_name,role,company_name) values(new.id,coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'),''),'Workwell member'),'job_seeker',null);return new;end; $$;
revoke all on function private.handle_new_user() from public,anon,authenticated;
drop policy if exists "Employers can publish their own jobs" on public.jobs;
drop policy if exists "Employers can update their own jobs" on public.jobs;
drop policy if exists "Employers can delete their own jobs" on public.jobs;
drop policy if exists "Public jobs and employer-owned jobs are visible" on public.jobs;
create policy "Only published jobs are public" on public.jobs for select to anon,authenticated using(status='published');
drop policy if exists "Applicants and job owners can read applications" on public.applications;
drop policy if exists "Employers can update application status" on public.applications;
create policy "Applicants can read their own applications" on public.applications for select to authenticated using(applicant_id=(select auth.uid()));
revoke all on public.jobs from anon,authenticated;grant select on public.jobs to anon,authenticated;
revoke all on public.applications from anon,authenticated;grant select,insert on public.applications to authenticated;
