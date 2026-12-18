-- Rolls back 20261217000001_core.sql. Destroys all data in these tables: take a backup first.
-- The activity log is append-only, so its triggers are dropped before the table.

drop trigger if exists activity_log_no_update on public.activity_log;
drop trigger if exists activity_log_no_delete on public.activity_log;
drop trigger if exists activity_log_no_truncate on public.activity_log;

drop table if exists public.backup_codes;
drop table if exists public.sign_in_attempts;
drop table if exists public.activity_log;
drop table if exists public.trips;
drop table if exists public.travel_documents;
drop table if exists public.passengers;
drop table if exists public.clients;
drop table if exists public.staff_profiles;

drop function if exists public.clear_sign_in_attempts(text);
drop function if exists public.record_failed_sign_in(text, integer, interval);
drop function if exists public.sign_in_lock(text);
drop function if exists public.activity_log_is_append_only();
drop function if exists public.can_read_travel_data();
drop function if exists public.is_verified_session();
drop function if exists public.app_role();

drop type if exists public.name_match;
drop type if exists public.trip_status;
drop type if exists public.verification_status;
drop type if exists public.document_type;
drop type if exists public.account_type;
drop type if exists public.staff_role;
