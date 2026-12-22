-- Activity log: only IT can read it (decided 2026-12-22). Staff Admins and Staff cannot.
-- Rollback: supabase/rollback/20261222000004_activity_log_it_only.down.sql
--
-- The log itself is unchanged: still append-only, written only by server code.
-- It never holds document numbers, passwords, codes or email addresses, and screens show
-- record references, not passenger names.

-- "if exists": safe to run again if part of this file already ran.
drop policy if exists "Staff Admins read the activity log" on public.activity_log;
drop policy if exists "IT reads the activity log" on public.activity_log;
create policy "IT reads the activity log" on public.activity_log
  for select to authenticated using ((select public.is_verified_session()) and (select public.app_role()) = 'it');
