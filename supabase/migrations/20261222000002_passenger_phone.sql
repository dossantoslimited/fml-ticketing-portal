-- Corrections: every new passenger or customer must have a phone number. Email stays optional.
-- Rollback: supabase/rollback/20261222000002_passenger_phone.down.sql
--
-- People added before this change may have no phone yet; they are not blocked, but staff
-- cannot clear a phone number once one is saved.

drop policy if exists "Staff add passengers" on public.passengers;
create policy "Staff add passengers" on public.passengers
  for insert to authenticated
  with check ((select public.can_read_travel_data()) and closed_at is null and phone is not null);

-- A phone number, once saved, can be changed but not removed.
create or replace function public.passenger_keep_phone()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user = 'authenticated' and old.phone is not null and new.phone is null then
    raise exception 'A passenger''s phone number cannot be removed' using errcode = '23514';
  end if;
  return new;
end
$$;

drop trigger if exists passenger_keep_phone on public.passengers;
create trigger passenger_keep_phone before update on public.passengers
  for each row execute function public.passenger_keep_phone();

revoke execute on function public.passenger_keep_phone() from public, anon, authenticated;
