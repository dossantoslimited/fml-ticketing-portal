-- Slice 2: core tables, staff roles and row-level security.
-- Rollback: supabase/rollback/20261217000001_core.down.sql
--
-- Principles
--   * Every table has row-level security on. Nothing is readable by the anonymous role.
--   * Business data needs a signed-in, active staff member who has passed two-step verification (aal2).
--   * IT has no access to passenger, document or trip data.
--   * The activity log is append-only, enforced by the database, not the app.
--   * Sign-in attempt counters and backup codes are reachable only with the server's secret key.

create extension if not exists citext with schema extensions;

-- ---------- types ----------

create type public.staff_role as enum ('staff_admin', 'staff', 'it');
create type public.account_type as enum ('client', 'customer');
create type public.document_type as enum ('passport', 'ghana_card');
create type public.verification_status as enum ('unverified', 'verified', 'rejected');
create type public.trip_status as enum ('booked', 'completed', 'cancelled');
create type public.name_match as enum ('match', 'mismatch', 'not_checked');

-- ---------- staff ----------

create table public.staff_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null check (length(trim(full_name)) between 2 and 120),
  role public.staff_role not null,
  active boolean not null default true,
  -- Accounts created by a Staff Admin start with a temporary password.
  must_change_password boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Role of the signed-in user, or null if they have no active staff profile.
create or replace function public.app_role()
returns public.staff_role
language sql
stable
security definer
set search_path = ''
as $$
  select sp.role from public.staff_profiles sp where sp.user_id = auth.uid() and sp.active
$$;

-- True when the session passed two-step verification.
create or replace function public.is_verified_session()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
$$;

-- Staff Admin or Staff, verified. The gate for all passenger, document and trip data.
create or replace function public.can_read_travel_data()
returns boolean
language sql
stable
set search_path = ''
as $$
  select public.is_verified_session() and public.app_role() in ('staff_admin', 'staff')
$$;

-- ---------- business data ----------

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  name extensions.citext not null unique check (length(trim(name)) between 2 and 160),
  coordinator_name text,
  coordinator_email extensions.citext,
  coordinator_phone text,
  closed_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.passengers (
  id uuid primary key default gen_random_uuid(),
  account_type public.account_type not null,
  client_id uuid references public.clients (id) on delete restrict,
  full_name text not null check (length(trim(full_name)) between 2 and 160),
  email extensions.citext,
  phone text,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  -- Client passengers belong to a client; customers never do.
  constraint passenger_account_matches_client check ((account_type = 'client') = (client_id is not null))
);
create index passengers_client_id_idx on public.passengers (client_id);

create table public.travel_documents (
  id uuid primary key default gen_random_uuid(),
  passenger_id uuid not null references public.passengers (id) on delete restrict,
  type public.document_type not null,
  -- Sensitive. Screens never select it; it is read only for verification.
  document_number text,
  expires_on date,
  verification public.verification_status not null default 'unverified',
  uploaded_at timestamptz not null default now(),
  verified_at timestamptz,
  verified_by uuid references auth.users (id),
  constraint verified_has_details check (verification <> 'verified' or (expires_on is not null and verified_at is not null))
);
create index travel_documents_passenger_idx on public.travel_documents (passenger_id, type, uploaded_at desc);

create table public.trips (
  id uuid primary key default gen_random_uuid(),
  passenger_id uuid not null references public.passengers (id) on delete restrict,
  route text not null,
  flight text not null,
  departs_at timestamptz not null,
  arrives_at timestamptz not null,
  domestic boolean not null default false,
  status public.trip_status not null default 'booked',
  name_match public.name_match not null default 'not_checked',
  ticket_name text,
  created_at timestamptz not null default now(),
  constraint arrives_after_departure check (arrives_at > departs_at)
);
create index trips_departs_idx on public.trips (status, departs_at);
create index trips_passenger_idx on public.trips (passenger_id);

-- ---------- activity log (append-only) ----------

create table public.activity_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor uuid references auth.users (id) on delete set null,
  action text not null check (action ~ '^[a-z_.]+$'),
  subject_type text,
  subject_id text,
  -- Never put document numbers, passwords or codes in here.
  detail jsonb not null default '{}'::jsonb
);
create index activity_log_at_idx on public.activity_log (at desc);

create or replace function public.activity_log_is_append_only()
returns trigger
language plpgsql
as $$
begin
  raise exception 'The activity log cannot be changed or deleted';
end
$$;

create trigger activity_log_no_update before update on public.activity_log
  for each row execute function public.activity_log_is_append_only();
create trigger activity_log_no_delete before delete on public.activity_log
  for each row execute function public.activity_log_is_append_only();
create trigger activity_log_no_truncate before truncate on public.activity_log
  for each statement execute function public.activity_log_is_append_only();

-- ---------- sign-in protection (server key only) ----------

create table public.sign_in_attempts (
  -- SHA-256 of the lower-cased email, so the table holds no addresses.
  email_hash text primary key check (email_hash ~ '^[0-9a-f]{64}$'),
  failed_count integer not null default 0 check (failed_count >= 0),
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);

create table public.backup_codes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  code_hash text not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index backup_codes_user_idx on public.backup_codes (user_id) where used_at is null;

-- ---------- row-level security ----------

alter table public.staff_profiles enable row level security;
alter table public.clients enable row level security;
alter table public.passengers enable row level security;
alter table public.travel_documents enable row level security;
alter table public.trips enable row level security;
alter table public.activity_log enable row level security;
alter table public.sign_in_attempts enable row level security;
alter table public.backup_codes enable row level security;

-- Nothing for anonymous visitors, anywhere.
revoke all on all tables in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;
revoke execute on all functions in schema public from anon, public;
grant execute on function public.app_role(), public.is_verified_session(), public.can_read_travel_data() to authenticated;

-- Signed-in users may read these tables; the policies below decide which rows.
-- Granted explicitly so the setup does not depend on Supabase's "grant API access automatically" switch.
grant usage on schema public to authenticated;
grant select on public.staff_profiles, public.clients, public.passengers, public.trips, public.activity_log to authenticated;

-- Staff can read their own profile during sign-in (before verification) to know what to do next.
create policy "Read own staff profile" on public.staff_profiles
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Staff Admins read all staff profiles" on public.staff_profiles
  for select to authenticated using ((select public.is_verified_session()) and (select public.app_role()) = 'staff_admin');
-- Changes to staff profiles go through server code with the secret key (slice 8), never the browser.
revoke insert, update, delete on public.staff_profiles from authenticated;

create policy "Staff read clients" on public.clients
  for select to authenticated using ((select public.can_read_travel_data()));
create policy "Staff read passengers" on public.passengers
  for select to authenticated using ((select public.can_read_travel_data()));
create policy "Staff read trips" on public.trips
  for select to authenticated using ((select public.can_read_travel_data()));
create policy "Staff read documents" on public.travel_documents
  for select to authenticated using ((select public.can_read_travel_data()));
-- Document numbers stay out of reach of the browser key entirely: grant every column except that one.
revoke select on public.travel_documents from authenticated;
grant select (id, passenger_id, type, expires_on, verification, uploaded_at, verified_at, verified_by)
  on public.travel_documents to authenticated;
-- Writes arrive with the screens that make them (slices 3 to 6).
revoke insert, update, delete on public.clients, public.passengers, public.trips, public.travel_documents from authenticated;

create policy "Staff Admins read the activity log" on public.activity_log
  for select to authenticated using ((select public.is_verified_session()) and (select public.app_role()) = 'staff_admin');
revoke insert, update, delete, truncate on public.activity_log from authenticated;

-- sign_in_attempts and backup_codes: no policies, and no grants for signed-in users.
revoke all on public.sign_in_attempts, public.backup_codes from authenticated;

-- ---------- lockout: atomic counters, callable only with the server's secret key ----------

-- Current lock, if any. Never reveals whether an account exists: any email can be locked.
create or replace function public.sign_in_lock(p_email_hash text)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select a.locked_until from public.sign_in_attempts a
  where a.email_hash = p_email_hash and a.locked_until > now()
$$;

-- Records a failed attempt in one statement and locks after p_max failures.
-- Returns attempts left before a lock (0 when this attempt caused the lock) and the lock end.
create or replace function public.record_failed_sign_in(p_email_hash text, p_max integer, p_lock interval)
returns table (attempts_left integer, locked_until timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
  v_until timestamptz;
begin
  insert into public.sign_in_attempts as a (email_hash, failed_count, updated_at)
  values (p_email_hash, 1, now())
  on conflict (email_hash) do update set
    -- A lock that has run out starts a fresh count.
    failed_count = case when a.locked_until is not null and a.locked_until <= now() then 1 else a.failed_count + 1 end,
    locked_until = case when a.locked_until is not null and a.locked_until <= now() then null else a.locked_until end,
    updated_at = now()
  returning a.failed_count, a.locked_until into v_count, v_until;

  if v_count >= p_max then
    update public.sign_in_attempts a
      set locked_until = now() + p_lock, failed_count = 0, updated_at = now()
      where a.email_hash = p_email_hash
      returning a.locked_until into v_until;
    return query select 0, v_until;
  else
    return query select p_max - v_count, null::timestamptz;
  end if;
end
$$;

create or replace function public.clear_sign_in_attempts(p_email_hash text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.sign_in_attempts where email_hash = p_email_hash
$$;

revoke execute on function public.sign_in_lock(text), public.record_failed_sign_in(text, integer, interval), public.clear_sign_in_attempts(text)
  from public, anon, authenticated;
grant execute on function public.sign_in_lock(text), public.record_failed_sign_in(text, integer, interval), public.clear_sign_in_attempts(text)
  to service_role;
