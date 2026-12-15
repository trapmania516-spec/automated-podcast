-- Allow signed-in members to update only the profile contact and country fields
-- used by the application form and country selector.
-- The existing "Members can update their own profile" RLS policy continues
-- to restrict each update to the member's own profile row.
grant update (phone, preferred_country_code)
on table public.profiles
to authenticated;
