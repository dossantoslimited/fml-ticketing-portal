-- Staff and access: Staff Admins and IT manage staff accounts (decided 2026-12-22).
-- Rollback: supabase/rollback/20261222000003_staff_access.down.sql
--
-- Reading: Staff Admins and IT (verified) can list all staff profiles.
-- Changing: still only through server code with the secret key, after the server checks the
-- person's role. The browser can never change a staff profile directly.

-- True for a verified Staff Admin or IT: the people who manage staff accounts.

