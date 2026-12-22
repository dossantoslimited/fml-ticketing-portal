-- Undoes 20261222000001_trip_changes.sql. Run before the older rollbacks.
-- WARNING: deletes the cancellation reasons and dates. Cancelled trips stay cancelled.

drop trigger if exists trip_on_change on public.trips;
drop function if exists public.trip_on_change();
drop policy if exists "Staff change booked trips" on public.trips;
revoke update on public.trips from authenticated;

-- Put back the slice 5 version of the insert trigger, which does not use trip_name_match.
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
   where d.passenger_id = new.passenger_id and d.verification = 'verified'
     and d.superseded_at is null and d.name_on_document is not null
   order by (d.type = 'passport') desc, d.verified_at desc
   limit 1;
  if new.ticket_name is null or doc_name is null then new.name_match := 'not_checked';
  elsif public.name_key(new.ticket_name) = public.name_key(doc_name) then new.name_match := 'match';
  else new.name_match := 'mismatch';
  end if;
  return new;
end
$$;
drop function if exists public.trip_name_match(uuid, text);

alter table public.trips
  drop constraint if exists cancel_reason_only_when_cancelled,
  drop column if exists cancel_reason,
  drop column if exists cancelled_at;
