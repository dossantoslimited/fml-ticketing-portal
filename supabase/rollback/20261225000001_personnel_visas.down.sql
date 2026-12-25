-- Undoes 20261225000001_personnel_visas.sql. Deletes every visa, permit and category on file.
-- Files already in storage stay there.
drop function if exists public.delete_entry_document(uuid);
drop table if exists public.entry_documents;
drop function if exists public.entry_document_set_author();

drop policy if exists "Staff add passengers" on public.passengers;
create policy "Staff add passengers" on public.passengers
  for insert to authenticated
  with check ((select public.can_read_travel_data()) and closed_at is null and phone is not null);
alter table public.passengers drop constraint if exists passenger_category_values;
alter table public.passengers drop column if exists category;

-- Deleting a person, as before visas and permits.
create or replace function public.delete_passenger(p_passenger_id uuid)
returns text[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_paths text[];
begin
  if not public.can_read_travel_data() then
    raise exception 'Only Staff Admins and Staff can delete passengers' using errcode = '42501';
  end if;
  if not exists (select 1 from public.passengers where id = p_passenger_id) then
    raise exception 'Passenger not found' using errcode = 'P0002';
  end if;
  select coalesce(array_agg(storage_path) filter (where storage_path is not null), '{}')
    into v_paths from public.travel_documents where passenger_id = p_passenger_id;
  delete from public.trips where passenger_id = p_passenger_id;
  update public.travel_documents set superseded_at = null, superseded_by = null where passenger_id = p_passenger_id;
  delete from public.travel_documents where passenger_id = p_passenger_id;
  delete from public.passengers where id = p_passenger_id;
  return v_paths;
end
$$;
