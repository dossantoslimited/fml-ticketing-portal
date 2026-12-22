-- Undoes 20261221000003_trips.sql. Run before the older rollbacks.
-- WARNING: deletes the flight segments of every trip. The trips themselves stay.
-- If any trip "arrives" before it "departs" (local times), restoring the old check fails:
-- fix or remove those trips first.

drop trigger if exists trip_set_name_match on public.trips;
drop function if exists public.trip_set_name_match();
drop function if exists public.name_key(text);
drop policy if exists "Staff add trips" on public.trips;
revoke insert on public.trips from authenticated;

alter table public.trips drop constraint if exists arrives_after_departure;
alter table public.trips add constraint arrives_after_departure check (arrives_at > departs_at);

alter table public.trips
  drop constraint if exists flight_length,
  drop constraint if exists route_length,
  drop constraint if exists ticket_name_length,
  drop column if exists segments;
