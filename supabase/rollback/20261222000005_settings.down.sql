-- Undoes 20261222000005_settings.sql. Removes the saved agency rules (the app then uses its
-- built-in defaults) and staff phone numbers.
drop policy if exists "Staff edit own profile" on public.staff_profiles;
revoke update (full_name, phone) on public.staff_profiles from authenticated;
alter table public.staff_profiles drop column if exists phone;
drop table if exists public.agency_settings;
drop function if exists public.agency_settings_stamp();
