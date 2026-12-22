-- Undoes 20261222000002_passenger_phone.sql (phone numbers become optional again). No data is lost.
drop trigger if exists passenger_keep_phone on public.passengers;
drop function if exists public.passenger_keep_phone();
drop policy if exists "Staff add passengers" on public.passengers;
create policy "Staff add passengers" on public.passengers
  for insert to authenticated
  with check ((select public.can_read_travel_data()) and closed_at is null);
