-- Settings: agency rules (Staff Admin only) and each person's own profile.
-- Rollback: supabase/rollback/20261222000005_settings.down.sql
-- Safe to run again: every step checks whether it already happened.

-- ---------- agency rules: one row ----------
create table if not exists public.agency_settings (
  id smallint primary key default 1 check (id = 1),
  -- Passports for international travel: months left at departure.
  passport_min_months smallint not null default 6 check (passport_min_months between 1 and 12),
  -- Warn this many months before expiry. At least one band each.
  passport_bands smallint[] not null default '{3,6,9}' check (cardinality(passport_bands) >= 1 and passport_bands <@ '{1,3,6,9}'::smallint[]),
  ghana_bands smallint[] not null default '{1,3}' check (cardinality(ghana_bands) >= 1 and ghana_bands <@ '{1,3,6}'::smallint[]),
  -- Sign-in security.
  max_attempts smallint not null default 5 check (max_attempts between 3 and 10),
  lock_minutes smallint not null default 10 check (lock_minutes between 5 and 60),
  idle_minutes smallint not null default 30 check (idle_minutes between 5 and 60),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);
insert into public.agency_settings (id) values (1) on conflict (id) do nothing;

alter table public.agency_settings enable row level security;
revoke all on public.agency_settings from anon, authenticated;
grant select on public.agency_settings to authenticated;
grant update (passport_min_months, passport_bands, ghana_bands, max_attempts, lock_minutes, idle_minutes) on public.agency_settings to authenticated;

-- Every active staff member's session reads the rules (the sign-out timer needs them before the code step).
drop policy if exists "Staff read agency settings" on public.agency_settings;
create policy "Staff read agency settings" on public.agency_settings
  for select to authenticated using ((select public.app_role()) is not null);
-- Only a verified Staff Admin changes them.
drop policy if exists "Staff Admins change agency settings" on public.agency_settings;
create policy "Staff Admins change agency settings" on public.agency_settings
  for update to authenticated
  using ((select public.is_verified_session()) and (select public.app_role()) = 'staff_admin')
  with check ((select public.is_verified_session()) and (select public.app_role()) = 'staff_admin');

-- Records who changed the rules, and when.
create or replace function public.agency_settings_stamp()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end
$$;
drop trigger if exists agency_settings_stamp on public.agency_settings;
create trigger agency_settings_stamp before update on public.agency_settings
  for each row execute function public.agency_settings_stamp();
revoke execute on function public.agency_settings_stamp() from public, anon, authenticated;

-- ---------- own profile: display name and phone ----------
alter table public.staff_profiles add column if not exists phone text check (phone is null or length(phone) between 7 and 20);
grant update (full_name, phone) on public.staff_profiles to authenticated;
drop policy if exists "Staff edit own profile" on public.staff_profiles;
create policy "Staff edit own profile" on public.staff_profiles
  for update to authenticated
  using (user_id = (select auth.uid()) and (select public.is_verified_session()) and active)
  with check (user_id = (select auth.uid()));
