-- Slice 5: staff add trips (bookings) from the Trips page or a passenger's profile.
-- Rollback: supabase/rollback/20261221000003_trips.down.sql
--
-- Rules the database enforces, whatever the app does:
--   * Only verified Staff Admins and Staff may add trips, and only for open profiles.
--   * New trips always start as "booked".
--   * "Does the ticket name match the document?" is worked out by the database from the
--     passenger's current verified document, so it cannot be set by hand.

-- ---------- flight segments ----------

-- Each leg of the journey: flight, from, to, departs, arrives (local times, as on the ticket).
alter table public.trips
  add column segments jsonb not null default '[]'::jsonb check (jsonb_typeof(segments) = 'array' and jsonb_array_length(segments) <= 8),
  add constraint ticket_name_length check (ticket_name is null or length(trim(ticket_name)) between 2 and 160),
  add constraint route_length check (length(route) between 7 and 80),
  add constraint flight_length check (length(flight) between 3 and 80);

-- Times are local to each airport, as printed on tickets, so a short westbound flight can
-- "arrive" before it "departs" on the clock. Allow that, within a day.
alter table public.trips drop constraint arrives_after_departure;
alter table public.trips add constraint arrives_after_departure check (arrives_at > departs_at - interval '1 day');

-- ---------- who may add trips ----------

grant insert (passenger_id, route, flight, departs_at, arrives_at, domestic, ticket_name, segments)
  on public.trips to authenticated;
grant select (segments) on public.trips to authenticated;

create policy "Staff add trips" on public.trips
  for insert to authenticated
  with check (
    (select public.can_read_travel_data())
    and status = 'booked'
    and exists (select 1 from public.passengers p where p.id = passenger_id and p.closed_at is null)
  );

-- Letters only, word order ignored: "Owusu-Ansah Abena" equals "ABENA OWUSU ANSAH".
create or replace function public.name_key(p_name text)
returns text
language sql
immutable
set search_path = ''
as $$
  select array_to_string(array(
    select w from unnest(string_to_array(trim(regexp_replace(upper(coalesce(p_name, '')), '[^A-Z]+', ' ', 'g')), ' ')) as w
    where w <> '' order by w), ' ')
$$;

-- Sets status and the name check on every new trip.
create or replace function public.trip_set_name_match()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  doc_name text;
begin
  new.status := 'booked';
  select d.name_on_document into doc_name
    from public.travel_documents d
   where d.passenger_id = new.passenger_id
     and d.verification = 'verified'
     and d.superseded_at is null
     and d.name_on_document is not null
   order by (d.type = 'passport') desc, d.verified_at desc
   limit 1;

  if new.ticket_name is null or doc_name is null then
    new.name_match := 'not_checked';
  elsif public.name_key(new.ticket_name) = public.name_key(doc_name) then
    new.name_match := 'match';
  else
    new.name_match := 'mismatch';
  end if;
  return new;
end
$$;

create trigger trip_set_name_match before insert on public.trips
  for each row execute function public.trip_set_name_match();

revoke execute on function public.trip_set_name_match() from public, anon, authenticated;
