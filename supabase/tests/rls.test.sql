-- Row-level security tests. Run with: npx supabase test db  (needs Docker, or a linked project)
-- Each block switches to a role and a fake JWT, then checks what that person can see or change.
begin;
create extension if not exists pgtap with schema extensions;
select plan(62);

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
select throws_ok($$insert into public.passengers (account_type, full_name) values ('customer', 'No Phone')$$, '42501', null, 'a new passenger needs a phone number');
select lives_ok($$insert into public.passengers (account_type, full_name, phone) values ('customer', 'New Customer', '+233 24 000 0000')$$, 'verified staff add a customer');
select lives_ok($$insert into public.clients (name, coordinator_name) values ('Test Client Ltd', 'Test Coordinator')$$, 'verified staff register a client');
select throws_ok($$update public.passengers set full_name = 'Changed' where full_name = 'Test Passenger'$$, '42501', null, 'names cannot be edited');
select throws_ok($$delete from public.passengers$$, '42501', null, 'passengers cannot be deleted');
select lives_ok($$update public.passengers set closed_at = now(), closed_reason = 'other' where full_name = 'New Customer'$$, 'staff close a profile');
select throws_ok($$update public.passengers set closed_at = null, closed_reason = null where full_name = 'New Customer'$$, '42501', null, 'staff cannot reopen a profile');
select is((select count(*) from public.activity_log)::int, 0, 'staff cannot read the activity log');
select throws_ok($$select public.delete_passenger(gen_random_uuid())$$, 'P0002', null, 'Staff may delete passengers (an unknown id is reported)');
select throws_ok('select document_number from public.travel_documents', '42501', null, 'document numbers are not selectable');
select lives_ok($$insert into public.travel_documents (passenger_id, type, document_number, expires_on, verification)
  select id, 'passport', 'G1207746', '2030-01-01', 'verified' from public.passengers where full_name = 'Test Passenger'$$, 'staff add a verified passport');
select is((select verified_by from public.travel_documents where number_masked = 'G12•••46'), '22222222-2222-4222-8222-222222222222'::uuid, 'the database records who verified it');
select lives_ok($$insert into public.travel_documents (passenger_id, type, document_number, expires_on, verification)
  select id, 'passport', 'G3810275', '2036-11-02', 'verified' from public.passengers where full_name = 'Test Passenger'$$, 'staff add a renewed passport');
select is((select count(*) from public.travel_documents where superseded_at is not null)::int, 1, 'the renewed passport supersedes the old one');
select is(public.document_number_holder('passport', 'g3810275'), (select id from public.passengers where full_name = 'Test Passenger'), 'staff can check who holds a number');
select throws_ok($$update public.travel_documents set expires_on = '2040-01-01'$$, '42501', null, 'documents cannot be edited');
select lives_ok($$insert into public.trips (passenger_id, route, flight, departs_at, arrives_at, ticket_name)
  select id, 'ACC → JNB', 'SA 53', '2027-01-10 13:20+00', '2027-01-10 22:00+00', 'Test Passenger' from public.passengers where full_name = 'Test Passenger'$$, 'staff add a trip');
select is((select name_match::text from public.trips where flight = 'SA 53'), 'not_checked', 'no document name yet, so the name is not checked');
select throws_ok($$insert into public.trips (passenger_id, route, flight, departs_at, arrives_at)
  select id, 'ACC → LHR', 'BA 78', '2027-01-10 13:20+00', '2027-01-10 22:00+00' from public.passengers where full_name = 'New Customer'$$, '42501', null, 'no trips for closed profiles');
select lives_ok($$update public.trips set flight = 'SA 55' where flight = 'SA 53'$$, 'staff change a booked trip');
select throws_ok($$update public.trips set status = 'cancelled' where flight = 'SA 55'$$, '23514', null, 'a cancellation needs a reason');
select lives_ok($$update public.trips set status = 'cancelled', cancel_reason = 'rebooked' where flight = 'SA 55'$$, 'staff cancel a trip with a reason');
select is((select count(*) from public.trips where flight = 'SA 55' and cancelled_at is not null)::int, 1, 'the cancellation date is recorded');
update public.trips set status = 'booked', cancel_reason = null where flight = 'SA 55';
select is((select status::text from public.trips where flight = 'SA 55'), 'cancelled', 'a cancelled trip cannot be booked again');
select throws_ok($$delete from public.trips$$, '42501', null, 'trips cannot be deleted');
select throws_ok($$insert into public.passengers (account_type, client_id, full_name, phone) select 'client', id, 'No Category', '+233 24 000 0001' from public.clients$$, '42501', null, 'a person under a client needs a category');
select lives_ok($$insert into public.passengers (account_type, client_id, category, full_name, phone) select 'client', id, 'expatriate', 'Test Expatriate', '+233 24 000 0002' from public.clients$$, 'staff add an expatriate');
select throws_ok($$update public.passengers set category = 'local' where full_name = 'Test Passenger'$$, '23514', null, 'a walk-in has no category');
select lives_ok($$insert into public.entry_documents (passenger_id, kind, country, document_number, expires_on) select id, 'visa', 'Ghana', 'V1234567', '2028-01-01' from public.passengers where full_name = 'Test Passenger'$$, 'staff add a visa');
select lives_ok($$insert into public.entry_documents (passenger_id, kind, permit_type, document_number, expires_on) select id, 'permit', 'work', 'WP/2026-001', '2028-01-01' from public.passengers where full_name = 'Test Expatriate'$$, 'staff add a work permit');
select throws_ok($$insert into public.entry_documents (passenger_id, kind, permit_type, document_number, expires_on) select id, 'visa', 'work', 'V1234567', '2028-01-01' from public.passengers where full_name = 'Test Passenger'$$, '23514', null, 'a visa needs a country');
select throws_ok('select document_number from public.entry_documents', '42501', null, 'visa and permit numbers are not selectable');
select is((select number_masked from public.entry_documents where kind = 'visa'), 'V1•••67', 'screens see a masked visa number');
select throws_ok($$insert into public.entry_documents (passenger_id, kind, country, document_number, expires_on) select id, 'visa', 'Ghana', 'V1234567', '2028-01-01' from public.passengers where full_name = 'New Customer'$$, '42501', null, 'no visas for closed profiles');
select lives_ok($$select public.delete_entry_document((select id from public.entry_documents where kind = 'permit'))$$, 'staff delete a permit added by mistake');

-- Staff before two-step verification: no travel data.
select pg_temp.as_user('22222222-2222-4222-8222-222222222222', 'aal1');
select is((select count(*) from public.passengers)::int, 0, 'unverified session reads no passengers');
select is((select count(*) from public.staff_profiles)::int, 1, 'unverified session still reads its own profile');

-- IT, verified: no travel data at all.
select pg_temp.as_user('33333333-3333-4333-8333-333333333333', 'aal2');
select is((select count(*) from public.passengers)::int, 0, 'IT reads no passengers');
select is((select count(*) from public.trips)::int, 0, 'IT reads no trips');
select is((select count(*) from public.entry_documents)::int, 0, 'IT reads no visas or permits');
select throws_ok($$select public.delete_entry_document(gen_random_uuid())$$, '42501', null, 'IT cannot delete visas or permits');
select throws_ok($$insert into public.clients (name) values ('IT Client')$$, '42501', null, 'IT cannot register clients');
select is((select count(*) from public.staff_profiles)::int, 3, 'IT reads all staff profiles');
select is((select count(*) from public.activity_log)::int, 1, 'IT reads the activity log');
update public.agency_settings set idle_minutes = 60;
select is((select idle_minutes from public.agency_settings)::int, 30, 'IT cannot change agency settings');
select throws_ok($$select public.delete_passenger(gen_random_uuid())$$, '42501', null, 'IT cannot delete passengers');
select lives_ok($$update public.staff_profiles set phone = '+233 24 000 0000' where user_id = auth.uid()$$, 'IT edits their own phone');
select throws_ok($$update public.staff_profiles set role = 'staff_admin'$$, '42501', null, 'IT cannot change staff profiles from the browser');
select throws_ok($$insert into public.travel_documents (passenger_id, type, verification) values (gen_random_uuid(), 'passport', 'unverified')$$, '42501', null, 'IT cannot add documents');

-- Signed-in non-staff: nothing.
select pg_temp.as_user('44444444-4444-4444-8444-444444444444', 'aal2');
select is((select count(*) from public.passengers)::int, 0, 'non-staff reads no passengers');

-- Staff Admin, verified: reads all staff profiles, but not the activity log (IT only).
select pg_temp.as_user('11111111-1111-4111-8111-111111111111', 'aal2');
select is((select count(*) from public.activity_log)::int, 0, 'Staff Admin cannot read the activity log');
select lives_ok($$update public.agency_settings set idle_minutes = 20$$, 'Staff Admin changes agency settings');
select lives_ok($$select public.delete_passenger((select id from public.passengers where full_name = 'Test Passenger'))$$, 'Staff Admin deletes a passenger');
select is((select count(*) from public.passengers where full_name = 'Test Passenger')::int, 0, 'the deleted passenger is gone');
select throws_ok($$update public.agency_settings set idle_minutes = 99$$, '23514', null, 'agency settings stay within their limits');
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
