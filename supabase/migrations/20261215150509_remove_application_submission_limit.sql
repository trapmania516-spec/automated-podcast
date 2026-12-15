-- Remove the global per-applicant application cap.
-- Applicants may submit applications without a two-application or seven-day limit.
drop trigger if exists applications_two_per_user_limit on public.applications;
drop function if exists public.enforce_two_applications_per_user();
drop index if exists public.applications_active_limit_window_idx;
