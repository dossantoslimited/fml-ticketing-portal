-- Documents and profiles: open stored files, and let Staff Admins and Staff delete a wrong
-- document upload or a whole passenger (decided 2026-12-22). Reopening closed profiles already works.
-- Rollback: supabase/rollback/20261222000006_delete_and_files.down.sql
-- Safe to run again.
--
-- Deleting is permanent. The activity log keeps a record that something was deleted (with
-- reference ids only), and is never deleted itself.

-- Staff can see where a document's files are kept, to open them. The folder name holds no personal data.
grant select (storage_path) on public.travel_documents to authenticated;

-- Deletes one document. If it had replaced an older one, the older one becomes current again.
-- Returns the folder of its files, which the server then removes from storage.
create or replace function public.delete_document(p_document_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_path text;
begin
  if not public.can_read_travel_data() then
    raise exception 'Only Staff Admins and Staff can delete documents' using errcode = '42501';
  end if;
  select storage_path into v_path from public.travel_documents where id = p_document_id;
  if not found then
    raise exception 'Document not found' using errcode = 'P0002';
  end if;
  update public.travel_documents set superseded_at = null, superseded_by = null where superseded_by = p_document_id;
  delete from public.travel_documents where id = p_document_id;
  return v_path;
end
$$;

-- Deletes a passenger or customer with all their documents and trips.
-- Returns the folders of their document files, which the server then removes from storage.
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

revoke execute on function public.delete_document(uuid), public.delete_passenger(uuid) from public, anon;
grant execute on function public.delete_document(uuid), public.delete_passenger(uuid) to authenticated;
