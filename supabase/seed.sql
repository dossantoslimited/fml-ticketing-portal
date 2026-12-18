-- Development seed. Never run against production.
-- Fictional people and organisations. Dates are relative to the day the seed runs.
-- Staff accounts are not seeded: create them as described in README.md.

insert into public.clients (id, name, coordinator_name) values
  ('00000000-0000-4000-a000-000000000001', 'Volta Basin Energy Ltd', 'Kojo Antwi'),
  ('00000000-0000-4000-a000-000000000002', 'Akwaaba Logistics', 'Esi Ampofo'),
  ('00000000-0000-4000-a000-000000000003', 'Kente Capital Partners', 'Esi Boakye'),
  ('00000000-0000-4000-a000-000000000004', 'Coastline Mining Services', 'Fatima Iddrisu'),
  ('00000000-0000-4000-a000-000000000005', 'Northern Agro Holdings', 'Ibrahim Seidu');

insert into public.passengers (id, account_type, client_id, full_name) values
  ('00000000-0000-4000-b000-000000000001', 'client',   '00000000-0000-4000-a000-000000000001', 'Kwame Asante'),
  ('00000000-0000-4000-b000-000000000002', 'customer', null,                                   'Efua Mensah'),
  ('00000000-0000-4000-b000-000000000003', 'client',   '00000000-0000-4000-a000-000000000002', 'Yaw Boateng'),
  ('00000000-0000-4000-b000-000000000004', 'client',   '00000000-0000-4000-a000-000000000003', 'Abena Owusu-Ansah'),
  ('00000000-0000-4000-b000-000000000005', 'client',   '00000000-0000-4000-a000-000000000004', 'Kofi Darko'),
  ('00000000-0000-4000-b000-000000000006', 'client',   '00000000-0000-4000-a000-000000000001', 'Nana Ama Adjei'),
  ('00000000-0000-4000-b000-000000000007', 'customer', null,                                   'Joseph Ankrah'),
  ('00000000-0000-4000-b000-000000000008', 'client',   '00000000-0000-4000-a000-000000000005', 'Samuel Tetteh'),
  ('00000000-0000-4000-b000-000000000009', 'client',   '00000000-0000-4000-a000-000000000004', 'Linda Addo'),
  ('00000000-0000-4000-b000-000000000010', 'customer', null,                                   'Akosua Frimpong'),
  ('00000000-0000-4000-b000-000000000011', 'client',   '00000000-0000-4000-a000-000000000002', 'Daniel Quaye');

-- Accra is GMT all year, so UTC times are local times.
insert into public.trips (id, passenger_id, route, flight, departs_at, arrives_at, domestic, status, name_match, ticket_name) values
  ('00000000-0000-4000-c000-000000000001', '00000000-0000-4000-b000-000000000001', 'ACC → LHR', 'BA 078', current_date + 2 + time '22:40', current_date + 3 + time '06:15', false, 'booked', 'match', null),
  ('00000000-0000-4000-c000-000000000002', '00000000-0000-4000-b000-000000000002', 'ACC → DXB', 'EK 788', current_date + 3 + time '09:55', current_date + 3 + time '19:40', false, 'booked', 'match', null),
  ('00000000-0000-4000-c000-000000000003', '00000000-0000-4000-b000-000000000003', 'ACC → TML', 'AW 120', current_date + 5 + time '07:00', current_date + 5 + time '08:10', true,  'booked', 'match', null),
  ('00000000-0000-4000-c000-000000000004', '00000000-0000-4000-b000-000000000004', 'ACC → JNB', 'SA 53',  current_date + 8 + time '13:20', current_date + 8 + time '21:05', false, 'booked', 'match', null),
  ('00000000-0000-4000-c000-000000000005', '00000000-0000-4000-b000-000000000005', 'ACC → LOS → NBO', 'KQ 511, KQ 533', current_date + 11 + time '06:30', current_date + 11 + time '17:50', false, 'booked', 'mismatch', 'KOFI DARKO A'),
  ('00000000-0000-4000-c000-000000000006', '00000000-0000-4000-b000-000000000006', 'ACC → AMS', 'KL 590', current_date + 14 + time '23:15', current_date + 15 + time '07:05', false, 'booked', 'not_checked', null),
  ('00000000-0000-4000-c000-000000000007', '00000000-0000-4000-b000-000000000007', 'ACC → IAD', 'UA 613', current_date + 26 + time '21:00', current_date + 27 + time '05:40', false, 'booked', 'match', null),
  ('00000000-0000-4000-c000-000000000008', '00000000-0000-4000-b000-000000000008', 'ACC → CDG', 'AF 597', current_date - 17 + time '23:05', current_date - 16 + time '06:20', false, 'completed', 'match', null),
  ('00000000-0000-4000-c000-000000000009', '00000000-0000-4000-b000-000000000009', 'ACC → ABJ', 'HF 571', current_date + 6 + time '11:00', current_date + 6 + time '12:05', false, 'cancelled', 'match', null);

-- Expiry dates are set relative to each trip so every readiness status appears.
insert into public.travel_documents (passenger_id, type, expires_on, verification, uploaded_at, verified_at) values
  ('00000000-0000-4000-b000-000000000001', 'passport',   (current_date + 2  + interval '27 months')::date,            'verified',   now() - interval '90 days',  now() - interval '90 days'),
  ('00000000-0000-4000-b000-000000000002', 'passport',   (current_date + 3  + interval '6 months' + interval '13 days')::date, 'verified', now() - interval '200 days', now() - interval '200 days'),
  ('00000000-0000-4000-b000-000000000003', 'ghana_card', (current_date + 5  + interval '36 months')::date,            'verified',   now() - interval '60 days',  now() - interval '60 days'),
  ('00000000-0000-4000-b000-000000000004', 'passport',   (current_date + 8  + interval '3 months' + interval '12 days')::date, 'verified', now() - interval '300 days', now() - interval '300 days'),
  ('00000000-0000-4000-b000-000000000005', 'passport',   (current_date + 11 + interval '4 months' + interval '2 days')::date,  'verified', now() - interval '400 days', now() - interval '400 days'),
  ('00000000-0000-4000-b000-000000000005', 'passport',   null,                                                         'unverified', now() - interval '2 hours',  null),
  ('00000000-0000-4000-b000-000000000006', 'passport',   null,                                                         'unverified', now() - interval '1 day',    null),
  ('00000000-0000-4000-b000-000000000007', 'passport',   (current_date + 26 + interval '60 months')::date,            'verified',   now() - interval '30 days',  now() - interval '30 days'),
  ('00000000-0000-4000-b000-000000000008', 'passport',   current_date - 19,                                            'verified',   now() - interval '500 days', now() - interval '500 days'),
  ('00000000-0000-4000-b000-000000000009', 'passport',   (current_date + interval '24 months')::date,                 'verified',   now() - interval '100 days', now() - interval '100 days'),
  ('00000000-0000-4000-b000-000000000010', 'ghana_card', current_date - 8,                                             'verified',   now() - interval '700 days', now() - interval '700 days'),
  ('00000000-0000-4000-b000-000000000011', 'passport',   (current_date + interval '2 months')::date,                  'verified',   now() - interval '250 days', now() - interval '250 days');
