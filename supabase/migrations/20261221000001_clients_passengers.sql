-- Slice 3: clients and passengers can be added and edited from the screens.
-- Rollback: supabase/rollback/20261221000001_clients_passengers.down.sql
--
-- Writes run as the signed-in staff member, so row-level security decides, not just the app:
--   * Only verified Staff Admins and Staff may add or edit (IT and others may not).
--   * Column grants limit edits to contact details and closing a profile. Names, dates of birth,
--     sex and nationality come from the travel document and are not editable here.
--   * Nothing can be deleted. A closed profile can only be reopened by a Staff Admin.

-- ---------- new details from the design ----------

alter table public.clients
  add column coordinator_role text check (coordinator_role is null or length(coordinator_role) <= 80);

alter table public.passengers
  add column date_of_birth date check (date_of_birth is null or date_of_birth >= '1900-01-01'),
  add column sex text check (sex is null or sex in ('F', 'M', 'X')),
  add column nationality text check (nationality is null or length(trim(nationality)) between 2 and 60),
  add column closed_reason text check (closed_reason is null or closed_reason in ('changed_employer', 'left_company', 'requested_by_client', 'other')),
  -- A closed profile always says why it was closed.
  add constraint closed_has_reason check ((closed_at is null) = (closed_reason is null));

-- Basic shape checks, so bad contact details are refused even if they bypass the screens.
alter table public.clients
  add constraint coordinator_name_length check (coordinator_name is null or length(trim(coordinator_name)) between 2 and 120),
  add constraint coordinator_email_shape check (coordinator_email is null or coordinator_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  add constraint coordinator_phone_shape check (coordinator_phone is null or coordinator_phone ~ '^\+?[0-9 ]{7,20}$');
alter table public.passengers
  add constraint passenger_email_shape check (email is null or email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  add constraint passenger_phone_shape check (phone is null or phone ~ '^\+?[0-9 ]{7,20}$');

create index passengers_open_idx on public.passengers (account_type) where closed_at is null;

-- ---------- who may write ----------

-- Adding: whole rows, but only the columns a new record needs.
grant insert (name, coordinator_name, coordinator_role, coordinator_email, coordinator_phone)
  on public.clients to authenticated;
grant insert (account_type, client_id, full_name, date_of_birth, sex, nationality, email, phone)
  on public.passengers to authenticated;

-- Editing: contact details, and closing a passenger profile.
grant update (coordinator_name, coordinator_role, coordinator_email, coordinator_phone)
  on public.clients to authenticated;
grant update (email, phone, closed_at, closed_reason)
  on public.passengers to authenticated;

create policy "Staff add clients" on public.clients
  for insert to authenticated with check ((select public.can_read_travel_data()));
create policy "Staff edit clients" on public.clients
  for update to authenticated using ((select public.can_read_travel_data())) with check ((select public.can_read_travel_data()));

create policy "Staff add passengers" on public.passengers
  for insert to authenticated with check ((select public.can_read_travel_data()) and closed_at is null);
create policy "Staff edit passengers" on public.passengers
  for update to authenticated using ((select public.can_read_travel_data())) with check ((select public.can_read_travel_data()));

-- Reopening a closed profile is for Staff Admins only. A policy cannot see the old row, so a trigger checks.
create or replace function public.passenger_reopen_needs_admin()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.closed_at is not null and new.closed_at is null and current_user = 'authenticated'
     and coalesce(public.app_role()::text, '') <> 'staff_admin' then
    raise exception 'Only a Staff Admin can reopen a closed profile' using errcode = '42501';
  end if;
  return new;
end
$$;

create trigger passenger_reopen_needs_admin before update on public.passengers
  for each row execute function public.passenger_reopen_needs_admin();
