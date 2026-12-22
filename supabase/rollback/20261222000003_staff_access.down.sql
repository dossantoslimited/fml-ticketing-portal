-- Undoes 20261222000003_staff_access.sql. No data is lost.
drop trigger if exists staff_profile_touch on public.staff_profiles;
drop function if exists public.staff_profile_touch();
drop policy if exists "Staff managers read all staff profiles" on public.staff_profiles;
create policy "Staff Admins read all staff profiles" on public.staff_profiles
  for select to authenticated using ((select public.is_verified_session()) and (select public.app_role()) = 'staff_admin');
drop function if exists public.can_manage_staff();
