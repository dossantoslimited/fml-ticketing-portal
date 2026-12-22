-- Undoes 20261222000006_delete_and_files.sql. Nothing already deleted comes back.
drop function if exists public.delete_passenger(uuid);
drop function if exists public.delete_document(uuid);
revoke select (storage_path) on public.travel_documents from authenticated;
