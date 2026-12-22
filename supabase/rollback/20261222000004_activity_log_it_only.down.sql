-- Undoes 20261222000004_activity_log_it_only.sql (Staff Admins read the log again, IT does not). No data is lost.
drop policy if exists "IT reads the activity log" on public.activity_log;
create policy "Staff Admins read the activity log" on public.activity_log
  for select to authenticated using ((select public.is_verified_session()) and (select public.app_role()) = 'staff_admin');
