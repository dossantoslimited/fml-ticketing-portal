-- Undoes 20261221000002_documents.sql. Run before the older rollbacks.
-- WARNING: deletes the document details added by this slice (names, issue dates, file links,
-- superseded markers). Files already uploaded stay in Storage > travel-documents until you delete them there.

drop policy if exists "Staff open travel documents" on storage.objects;
drop policy if exists "Staff upload travel documents" on storage.objects;
-- The bucket is left in place, because Supabase refuses to delete a bucket that still has files.

drop function if exists public.document_number_holder(public.document_type, text);
drop trigger if exists document_supersede_previous on public.travel_documents;
drop function if exists public.document_supersede_previous();
drop trigger if exists document_set_verifier on public.travel_documents;
drop function if exists public.document_set_verifier();

drop policy if exists "Staff add documents" on public.travel_documents;
revoke insert on public.travel_documents from authenticated;

drop index if exists public.travel_documents_number_idx;
drop index if exists public.travel_documents_current_idx;

alter table public.travel_documents
  drop constraint if exists superseded_pair,
  drop constraint if exists issued_before_expiry,
  drop constraint if exists document_number_shape,
  drop column if exists number_masked,
  drop column if exists superseded_by,
  drop column if exists superseded_at,
  drop column if exists file_name,
  drop column if exists storage_path,
  drop column if exists capture,
  drop column if exists issued_on,
  drop column if exists nationality,
  drop column if exists name_on_document;
