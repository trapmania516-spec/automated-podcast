-- Allow the trusted admin Edge Function to update only recruitment decision fields.
-- Applicants and public clients receive no additional privileges.
GRANT UPDATE (status, decision_message, reviewed_at)
ON TABLE public.applications
TO service_role;
