-- Personnel categories (Expatriate, Local; private customers are Walk-ins), and visas and work permits.
-- Rollback: supabase/rollback/20261225000001_personnel_visas.down.sql
-- Safe to run again.
--
-- Rules the database enforces, whatever the app does:
--   * A client's person is an Expatriate or a Local. A Walk-in belongs to no client and has no category.
--   * Only verified Staff Admins and Staff may read or add visas and permits (IT may not).
--   * The full visa or permit number can be written but never read back; screens see a masked copy.
--   * Visas and permits are not edited: a mistake is deleted and added again, and the log records it.

-- ---------- category ----------

alter table public.passengers add column if not exists category text;
alter table public.passengers drop constraint if exists passenger_category_values;
alter table public.passengers add constraint passenger_category_values
  check (category is null or (category in ('expatriate', 'local') and account_type = 'client'));

-- People already on file: Ghanaians start as Local, everyone else as Expatriate. Staff can change it on the profile.
-- Profiles with no nationality are left unset, so nobody is guessed.
update public.passengers
   set category = case when nationality ilike 'ghana%' then 'local' else 'expatriate' end
 where account_type = 'client' and category is null and nationality is not null;

grant insert (category), update (category) on public.passengers to authenticated;

-- New people under a client must have a category.
drop policy if exists "Staff add passengers" on public.passengers;
create policy "Staff add passengers" on public.passengers
  for insert to authenticated
  with check (
    (select public.can_read_travel_data())
    and closed_at is null
    and phone is not null
    and (account_type = 'customer' or category is not null)
  );

-- ---------- visas and permits ----------

create table if not exists public.entry_documents (
  id uuid primary key default gen_random_uuid(),
  passenger_id uuid not null references public.passengers (id) on delete restrict,
  kind text not null check (kind in ('visa', 'permit')),
  -- For a visa: the country it is for.
  country text check (country is null or length(trim(country)) between 2 and 60),
  -- For a permit: work or residence.
  permit_type text check (permit_type is null or permit_type in ('work', 'residence')),
  -- Sensitive: written, never read back by the screens.
  document_number text not null check (document_number ~ '^[A-Z0-9/-]{3,30}$'),
  number_masked text generated always as (
    case when length(document_number) <= 5 then repeat('•', length(document_number))
         else left(document_number, 2) || '•••' || right(document_number, 2) end
  ) stored,
  issued_on date check (issued_on is null or issued_on >= '1900-01-01'),
  expires_on date not null,
  storage_path text check (storage_path is null or length(storage_path) <= 200),
  file_name text check (file_name is null or length(file_name) <= 200),
  added_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint entry_document_shape check (
    (kind = 'visa' and country is not null and permit_type is null)
    or (kind = 'permit' and permit_type is not null and country is null)
  ),
  constraint entry_issued_before_expiry check (issued_on is null or issued_on < expires_on)
);
create index if not exists entry_documents_passenger_idx on public.entry_documents (passenger_id, expires_on);

alter table public.entry_documents enable row level security;
revoke all on public.entry_documents from anon, authenticated;
-- Every column except the full number.
grant select (id, passenger_id, kind, country, permit_type, number_masked, issued_on, expires_on, storage_path, file_name, created_at)
  on public.entry_documents to authenticated;
grant insert (passenger_id, kind, country, permit_type, document_number, issued_on, expires_on, storage_path, file_name)
  on public.entry_documents to authenticated;

drop policy if exists "Staff read visas and permits" on public.entry_documents;
create policy "Staff read visas and permits" on public.entry_documents
  for select to authenticated using ((select public.can_read_travel_data()));
drop policy if exists "Staff add visas and permits" on public.entry_documents;
create policy "Staff add visas and permits" on public.entry_documents
  for insert to authenticated
  with check (
    (select public.can_read_travel_data())
    and exists (select 1 from public.passengers p where p.id = passenger_id and p.closed_at is null)
  );

-- Records who added it, from the signed-in person.
create or replace function public.entry_document_set_author()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.added_by := auth.uid();
  return new;
end
$$;
drop trigger if exists entry_document_set_author on public.entry_documents;
create trigger entry_document_set_author before insert on public.entry_documents
  for each row execute function public.entry_document_set_author();
revoke execute on function public.entry_document_set_author() from public, anon, authenticated;

-- ---------- deleting ----------

-- Deletes one visa or permit. Returns its file's folder, which the server then removes from storage.
create or replace function public.delete_entry_document(p_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_path text;
begin
  if not public.can_read_travel_data() then
    raise exception 'Only Staff Admins and Staff can delete visas and permits' using errcode = '42501';
  end if;
  delete from public.entry_documents where id = p_id returning storage_path into v_path;
  if not found then
    raise exception 'Visa or permit not found' using errcode = 'P0002';
  end if;
  return v_path;
end
$$;

-- Deleting a person now also deletes their visas and permits.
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
  select coalesce(array_agg(f.storage_path), '{}') into v_paths
    from (
      select storage_path from public.travel_documents where passenger_id = p_passenger_id
      union all
      select storage_path from public.entry_documents where passenger_id = p_passenger_id
    ) f
   where f.storage_path is not null;
  delete from public.trips where passenger_id = p_passenger_id;
  delete from public.entry_documents where passenger_id = p_passenger_id;
  update public.travel_documents set superseded_at = null, superseded_by = null where passenger_id = p_passenger_id;
  delete from public.travel_documents where passenger_id = p_passenger_id;
  delete from public.passengers where id = p_passenger_id;
  return v_paths;
end
$$;

revoke execute on function public.delete_entry_document(uuid), public.delete_passenger(uuid) from public, anon;
grant execute on function public.delete_entry_document(uuid), public.delete_passenger(uuid) to authenticated;

-- ---------- repair: staff profiles for IT ----------
-- 20261222000003_staff_access.sql was saved without its commands. They are here instead, and are
-- safe to run even where they were already applied. Without them IT sees no staff names in the
-- Activity log.

create or replace function public.can_manage_staff()
returns boolean
language sql
stable
set search_path = ''
as $$
  select public.is_verified_session() and public.app_role() in ('staff_admin', 'it')
$$;
revoke execute on function public.can_manage_staff() from public, anon;
grant execute on function public.can_manage_staff() to authenticated;

drop policy if exists "Staff Admins read all staff profiles" on public.staff_profiles;
drop policy if exists "Staff managers read all staff profiles" on public.staff_profiles;
create policy "Staff managers read all staff profiles" on public.staff_profiles
  for select to authenticated using ((select public.can_manage_staff()));

create or replace function public.staff_profile_touch()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end
$$;
drop trigger if exists staff_profile_touch on public.staff_profiles;
create trigger staff_profile_touch before update on public.staff_profiles
  for each row execute function public.staff_profile_touch();
revoke execute on function public.staff_profile_touch() from public, anon, authenticated;
