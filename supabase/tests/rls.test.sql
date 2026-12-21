-- Row-level security tests. Run with: npx supabase test db  (needs Docker, or a linked project)
-- Each block switches to a role and a fake JWT, then checks what that person can see or change.
begin;
create extension if not exists pgtap with schema extensions;
select plan(22);

-- Three staff users and one non-staff user.
insert into auth.users (id, email) values
  ('11111111-1111-4111-8111-111111111111', 'admin@test.example'),
  ('22222222-2222-4222-8222-222222222222', 'staff@test.example'),
  ('33333333-3333-4333-8333-333333333333', 'it@test.example'),
  ('44444444-4444-4444-8444-444444444444', 'stranger@test.example');
insert into public.staff_profiles (user_id, full_name, role, must_change_password) values
  ('11111111-1111-4111-8111-111111111111', 'Test Admin', 'staff_admin', false),
  ('22222222-2222-4222-8222-222222222222', 'Test Staff', 'staff', false),
  ('33333333-3333-4333-8333-333333333333', 'Test IT', 'it', false);
insert into public.passengers (account_type, full_name) values ('customer', 'Test Passenger');
insert into public.activity_log (action) values ('test.seed');

create or replace function pg_temp.as_user(uid uuid, aal text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', aal)::text, true);
$$;

-- Anonymous visitors see nothing.
set local role anon;
select throws_ok('select * from public.passengers', '42501', null, 'anon cannot read passengers');

-- Staff, verified: can read and add travel data, cannot read the activity log.
set local role authenticated;
select pg_temp.as_user('22222222-2222-4222-8222-222222222222', 'aal2');
select is((select count(*) from public.passengers)::int, 1, 'verified staff read passengers');
select lives_ok($$insert into public.passengers (account_type, full_name) values ('customer', 'New Customer')$$, 'verified staff add a customer');
select lives_ok($$insert into public.clients (name, coordinator_name) values ('Test Client Ltd', 'Test Coordinator')$$, 'verified staff register a client');
select throws_ok($$update public.passengers set full_name = 'Changed' where full_name = 'Test Passenger'$$, '42501', null, 'names cannot be edited');
select throws_ok($$delete from public.passengers$$, '42501', null, 'passengers cannot be deleted');
select lives_ok($$update public.passengers set closed_at = now(), closed_reason = 'other' where full_name = 'New Customer'$$, 'staff close a profile');
select throws_ok($$update public.passengers set closed_at = null, closed_reason = null where full_name = 'New Customer'$$, '42501', null, 'staff cannot reopen a profile');
select is((select count(*) from public.activity_log)::int, 0, 'staff cannot read the activity log');
select throws_ok('select document_number from public.travel_documents', '42501', null, 'document numbers are not selectable');

-- Staff before two-step verification: no travel data.
select pg_temp.as_user('22222222-2222-4222-8222-222222222222', 'aal1');
select is((select count(*) from public.passengers)::int, 0, 'unverified session reads no passengers');
select is((select count(*) from public.staff_profiles)::int, 1, 'unverified session still reads its own profile');

-- IT, verified: no travel data at all.
select pg_temp.as_user('33333333-3333-4333-8333-333333333333', 'aal2');
select is((select count(*) from public.passengers)::int, 0, 'IT reads no passengers');
select is((select count(*) from public.trips)::int, 0, 'IT reads no trips');
select throws_ok($$insert into public.clients (name) values ('IT Client')$$, '42501', null, 'IT cannot register clients');

-- Signed-in non-staff: nothing.
select pg_temp.as_user('44444444-4444-4444-8444-444444444444', 'aal2');
select is((select count(*) from public.passengers)::int, 0, 'non-staff reads no passengers');

-- Staff Admin, verified: reads the activity log and all staff profiles.
select pg_temp.as_user('11111111-1111-4111-8111-111111111111', 'aal2');
select is((select count(*) from public.activity_log)::int, 1, 'Staff Admin reads the activity log');
select is((select count(*) from public.staff_profiles)::int, 3, 'Staff Admin reads all staff profiles');
select lives_ok($$update public.passengers set closed_at = null, closed_reason = null where full_name = 'New Customer'$$, 'Staff Admin reopens a profile');

-- Lockout functions and counters are out of reach of signed-in users.
select throws_ok($$select public.sign_in_lock(repeat('a', 64))$$, '42501', null, 'signed-in users cannot call lockout functions');
select throws_ok($$select public.replace_backup_codes(auth.uid(), array['x'])$$, '42501', null, 'signed-in users cannot replace backup codes');

-- The activity log cannot be changed, even by the table owner.
reset role;
select throws_ok('delete from public.activity_log', 'P0001', 'The activity log cannot be changed or deleted', 'activity log is append-only');

select * from finish();
rollback;
