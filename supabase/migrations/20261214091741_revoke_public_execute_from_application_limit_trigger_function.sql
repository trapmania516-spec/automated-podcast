-- The application limit function is invoked only by the applications INSERT trigger.
-- Prevent direct RPC execution by anonymous and authenticated clients.
revoke execute on function public.enforce_two_applications_per_user() from public, anon, authenticated;
