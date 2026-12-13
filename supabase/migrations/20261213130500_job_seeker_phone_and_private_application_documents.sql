-- Add job seeker phone capture and private application document storage.
alter table public.profiles
  add column if not exists phone text;

alter table public.applications
  add column if not exists applicant_phone text,
  add column if not exists document_paths jsonb not null default '[]'::jsonb;

alter table public.applications
  drop constraint if exists applications_document_paths_array_check;
alter table public.applications
  add constraint applications_document_paths_array_check
  check (jsonb_typeof(document_paths) = 'array');

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, role, company_name, phone)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), 'Workwell member'),
    'job_seeker',
    null,
    nullif(trim(new.raw_user_meta_data ->> 'phone'), '')
  );
  return new;
end;
$$;
revoke all on function private.handle_new_user() from public, anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'application-documents',
  'application-documents',
  false,
  10485760,
  array[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'image/jpeg',
    'image/png'
  ]
)
on conflict (id) do update
set public = false,
    file_size_limit = 10485760,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Applicants can upload own application documents" on storage.objects;
create policy "Applicants can upload own application documents"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'application-documents'
  and (storage.foldername(name))[1] = (select auth.uid()::text)
  and exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role = 'job_seeker'
  )
);

drop policy if exists "Applicants can read own application documents" on storage.objects;
create policy "Applicants can read own application documents"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'application-documents'
  and (storage.foldername(name))[1] = (select auth.uid()::text)
);

drop policy if exists "Applicants can delete own application documents" on storage.objects;
create policy "Applicants can delete own application documents"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'application-documents'
  and (storage.foldername(name))[1] = (select auth.uid()::text)
);
