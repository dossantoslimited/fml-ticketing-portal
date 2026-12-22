-- Slice 4: staff upload a passport or Ghana Card, check the details read from it, and save it as verified.
-- Rollback: supabase/rollback/20261221000002_documents.down.sql
--
-- Rules the database enforces, whatever the app does:
--   * Only verified Staff Admins and Staff may add documents or read the files (IT may not).
--   * The full document number can be written but never read back by the browser key;
--     screens see only a masked copy (for example G38•••75).
--   * "Verified by" and "verified at" are filled in by the database from the signed-in person.
--   * A newly verified document replaces ("supersedes") the person's previous one of the same type.
--     Nothing is overwritten or deleted.
--   * Files go to a private storage bucket: JPG, PNG or PDF, 10 MB at most.

-- ---------- new details from the design ----------

alter table public.travel_documents
  add column name_on_document text check (name_on_document is null or length(trim(name_on_document)) between 2 and 160),
  add column nationality text check (nationality is null or length(trim(nationality)) between 2 and 60),
  add column issued_on date check (issued_on is null or issued_on >= '1900-01-01'),
  -- How the details were captured: read from the machine-readable lines, partly read, or typed.
  add column capture text check (capture is null or capture in ('read', 'partial', 'manual')),
  add column storage_path text check (storage_path is null or length(storage_path) <= 200),
  add column file_name text check (file_name is null or length(file_name) <= 200),
  add column superseded_at timestamptz,
  add column superseded_by uuid references public.travel_documents (id),
  -- Masked number, safe to show on screens: first three and last two characters.
  add column number_masked text generated always as (
    case when document_number is null then null
         when length(document_number) <= 5 then repeat('•', length(document_number))
         else left(document_number, 3) || '•••' || right(document_number, 2) end
  ) stored,
  add constraint document_number_shape check (document_number is null or document_number ~ '^[A-Z0-9-]{5,20}$'),
  add constraint issued_before_expiry check (issued_on is null or expires_on is null or issued_on < expires_on),
  add constraint superseded_pair check ((superseded_at is null) = (superseded_by is null));

-- Current documents, for the Documents screen and readiness checks.
create index travel_documents_current_idx on public.travel_documents (expires_on) where superseded_at is null;
-- Finding whether a number is already on file.
create index travel_documents_number_idx on public.travel_documents (type, document_number) where superseded_at is null;

-- ---------- who may read and write ----------

-- Screens may read the new columns, including the masked number, but still not the full number.
grant select (name_on_document, nationality, issued_on, capture, file_name, superseded_at, superseded_by, number_masked)
  on public.travel_documents to authenticated;

-- Adding a document. verified_by, verified_at and superseded_* are set by the database, not the app.
grant insert (passenger_id, type, document_number, expires_on, verification, name_on_document, nationality, issued_on, capture, storage_path, file_name)
  on public.travel_documents to authenticated;

create policy "Staff add documents" on public.travel_documents
  for insert to authenticated
  with check ((select public.can_read_travel_data()) and verification in ('unverified', 'verified'));

-- Fills in who verified the document and when, from the signed-in person.
create or replace function public.document_set_verifier()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.verification = 'verified' then
    new.verified_by := auth.uid();
    new.verified_at := now();
  else
    new.verified_by := null;
    new.verified_at := null;
  end if;
  new.superseded_at := null;
  new.superseded_by := null;
  return new;
end
$$;

create trigger document_set_verifier before insert on public.travel_documents
  for each row execute function public.document_set_verifier();

-- A new verified document supersedes the person's earlier documents of the same type.
-- Runs with the owner's rights because staff have no update rights on documents.
create or replace function public.document_supersede_previous()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.verification = 'verified' then
    update public.travel_documents
       set superseded_at = now(), superseded_by = new.id
     where passenger_id = new.passenger_id
       and type = new.type
       and id <> new.id
       and superseded_at is null;
  end if;
  return null;
end
$$;

create trigger document_supersede_previous after insert on public.travel_documents
  for each row execute function public.document_supersede_previous();

-- Who already holds this document number, if anyone. Returns the passenger id only, never the number.
create or replace function public.document_number_holder(p_type public.document_type, p_number text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$ 
  select d.passenger_id
    from public.travel_documents d
   where public.can_read_travel_data()
     and d.type = p_type
     and d.document_number = upper(trim(p_number))
     and d.superseded_at is null
   limit 1
$$;

revoke execute on function public.document_number_holder(public.document_type, text) from public, anon;
grant execute on function public.document_number_holder(public.document_type, text) to authenticated;
revoke execute on function public.document_supersede_previous() from public, anon, authenticated;
revoke execute on function public.document_set_verifier() from public, anon, authenticated;

-- ---------- private file storage ----------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('travel-documents', 'travel-documents', false, 10485760, array['image/jpeg', 'image/png', 'application/pdf'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Staff may add files and open them. Nobody may change or delete them from the app.
create policy "Staff upload travel documents" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'travel-documents' and (select public.can_read_travel_data()));
create policy "Staff open travel documents" on storage.objects
  for select to authenticated
  using (bucket_id = 'travel-documents' and (select public.can_read_travel_data()));
