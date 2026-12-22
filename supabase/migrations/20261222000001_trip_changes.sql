-- Slice 5b: staff change a booked trip's flights or ticket name, or cancel it with a reason.
-- Rollback: supabase/rollback/20261222000001_trip_changes.down.sql
--
-- Rules the database enforces, whatever the app does:
--   * Only verified Staff Admins and Staff may change trips, and only trips still "booked".
--   * A trip can be cancelled, never deleted, and a cancelled trip cannot be booked again
--     (book a new trip instead, so the history stays true).
--   * Who the trip is for cannot be changed.
--   * The name check is worked out again by the database whenever the ticket name changes.

alter table public.trips
  add column cancelled_at timestamptz,
  add column cancel_reason text check (cancel_reason is null or cancel_reason in ('client_cancelled', 'rebooked', 'visa_refused', 'other')),
  add constraint cancel_reason_only_when_cancelled check (cancel_reason is null or status = 'cancelled');

grant select (cancelled_at, cancel_reason) on public.trips to authenticated;
grant update (route, flight, departs_at, arrives_at, domestic, ticket_name, segments, status, cancel_reason)
  on public.trips to authenticated;

create policy "Staff change booked trips" on public.trips
  for update to authenticated
  using ((select public.can_read_travel_data()) and status = 'booked')
  with check ((select public.can_read_travel_data()) and status in ('booked', 'cancelled'));

-- Whether a ticket name matches the passenger's current verified document.
create or replace function public.trip_name_match(p_passenger uuid, p_ticket_name text)
returns public.name_match
language sql
stable
set search_path = ''
as $$
  select case
    when p_ticket_name is null or doc.name_on_document is null then 'not_checked'::public.name_match
    when public.name_key(p_ticket_name) = public.name_key(doc.name_on_document) then 'match'::public.name_match
    else 'mismatch'::public.name_match
  end
  from (select null) as one
  left join lateral (
    select d.name_on_document
      from public.travel_documents d
     where d.passenger_id = p_passenger
       and d.verification = 'verified'
       and d.superseded_at is null
       and d.name_on_document is not null
     order by (d.type = 'passport') desc, d.verified_at desc
     limit 1
  ) as doc on true
$$;

-- New trips: always booked, name checked.
create or replace function public.trip_set_name_match()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.status := 'booked';
  new.cancelled_at := null;
  new.cancel_reason := null;
  new.name_match := public.trip_name_match(new.passenger_id, new.ticket_name);
  return new;
end
$$;

-- Changed trips: name checked again; a cancellation records when and why.
create or replace function public.trip_on_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user = 'authenticated' then
    if new.passenger_id <> old.passenger_id then
      raise exception 'A trip cannot be moved to another person' using errcode = '42501';
    end if;
    if new.status = 'cancelled' and new.cancel_reason is null then
      raise exception 'A cancelled trip needs a reason' using errcode = '23514';
    end if;
  end if;
  new.name_match := public.trip_name_match(new.passenger_id, new.ticket_name);
  if new.status = 'cancelled' and old.status <> 'cancelled' then
    new.cancelled_at := now();
  end if;
  return new;
end
$$;

create trigger trip_on_change before update on public.trips
  for each row execute function public.trip_on_change();

revoke execute on function public.trip_on_change() from public, anon, authenticated;
