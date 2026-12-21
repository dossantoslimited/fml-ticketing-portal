-- Undoes 20261221000001_clients_passengers.sql. Run this before the older rollbacks.
-- Warning: the dropped columns lose their data (dates of birth, nationality, closing reasons, coordinator roles).
drop trigger if exists passenger_reopen_needs_admin on public.passengers;
drop function if exists public.passenger_reopen_needs_admin();

drop policy if exists "Staff edit passengers" on public.passengers;
drop policy if exists "Staff add passengers" on public.passengers;
drop policy if exists "Staff edit clients" on public.clients;
drop policy if exists "Staff add clients" on public.clients;

revoke insert, update on public.clients, public.passengers from authenticated;

drop index if exists public.passengers_open_idx;

alter table public.passengers
  drop constraint if exists passenger_phone_shape,
  drop constraint if exists passenger_email_shape,
  drop constraint if exists closed_has_reason,
  drop column if exists closed_reason,
  drop column if exists nationality,
  drop column if exists sex,
  drop column if exists date_of_birth;

alter table public.clients
  drop constraint if exists coordinator_phone_shape,
  drop constraint if exists coordinator_email_shape,
  drop constraint if exists coordinator_name_length,
  drop column if exists coordinator_role;
