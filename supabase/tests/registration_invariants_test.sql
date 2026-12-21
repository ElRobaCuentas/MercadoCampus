begin;
select plan(19);

insert into auth.users(id, email, email_confirmed_at) values
    ('12000000-0000-4000-8000-000000000001', 'fixture@unmsm.edu.pe', now()),
    ('12000000-0000-4000-8000-000000000002', 'a..b@unmsm.edu.pe', now()),
    ('12000000-0000-4000-8000-000000000003', '.a@unmsm.edu.pe', now()),
    ('12000000-0000-4000-8000-000000000004', repeat('a', 64) || '@unmsm.edu.pe', now()),
    ('12000000-0000-4000-8000-000000000005', repeat('a', 65) || '@unmsm.edu.pe', now());
insert into auth.sessions(id, user_id) values
    ('22000000-0000-4000-8000-000000000001', '12000000-0000-4000-8000-000000000001'),
    ('22000000-0000-4000-8000-000000000002', '12000000-0000-4000-8000-000000000001'),
    ('22000000-0000-4000-8000-000000000003', '12000000-0000-4000-8000-000000000002'),
    ('22000000-0000-4000-8000-000000000004', '12000000-0000-4000-8000-000000000003'),
    ('22000000-0000-4000-8000-000000000005', '12000000-0000-4000-8000-000000000004'),
    ('22000000-0000-4000-8000-000000000006', '12000000-0000-4000-8000-000000000005');
insert into auth.mfa_amr_claims(id, session_id, authentication_method, created_at, updated_at) values
    ('32000000-0000-4000-8000-000000000001', '22000000-0000-4000-8000-000000000001', 'otp', now(), now()),
    ('32000000-0000-4000-8000-000000000002', '22000000-0000-4000-8000-000000000002', 'otp', now() + interval '1 day', now()),
    ('32000000-0000-4000-8000-000000000003', '22000000-0000-4000-8000-000000000003', 'otp', now(), now()),
    ('32000000-0000-4000-8000-000000000004', '22000000-0000-4000-8000-000000000004', 'otp', now(), now()),
    ('32000000-0000-4000-8000-000000000005', '22000000-0000-4000-8000-000000000005', 'otp', now(), now()),
    ('32000000-0000-4000-8000-000000000006', '22000000-0000-4000-8000-000000000006', 'otp', now(), now());

select ok(not registration_private.record_otp('12000000-0000-4000-8000-000000000001', '22000000-0000-4000-8000-000000000002', 'fixture@unmsm.edu.pe'), 'Future OTP evidence is rejected');
select ok(not registration_private.record_otp('12000000-0000-4000-8000-000000000002', '22000000-0000-4000-8000-000000000003', 'a..b@unmsm.edu.pe'), 'Malformed institutional email is rejected');
select ok(not registration_private.record_otp('12000000-0000-4000-8000-000000000003', '22000000-0000-4000-8000-000000000004', '.a@unmsm.edu.pe'), 'Leading dot is rejected');
select ok(registration_private.record_otp('12000000-0000-4000-8000-000000000004', '22000000-0000-4000-8000-000000000005', repeat('a', 64) || '@unmsm.edu.pe'), '64-character local part is accepted');
select ok(not registration_private.record_otp('12000000-0000-4000-8000-000000000005', '22000000-0000-4000-8000-000000000006', repeat('a', 65) || '@unmsm.edu.pe'), '65-character local part is rejected');
select ok(registration_private.record_otp('12000000-0000-4000-8000-000000000001', '22000000-0000-4000-8000-000000000001', 'fixture@unmsm.edu.pe'), 'Current OTP evidence is recorded');
set local role authenticated;
set local request.jwt.claims = '{"sub":"12000000-0000-4000-8000-000000000001","email":"fixture@unmsm.edu.pe","session_id":"22000000-0000-4000-8000-000000000001"}';
select is(public.complete_registration('', 'Apellido', '2000-01-01', 'none', 'local-test-v1', 'local-test-v1'), 'invalid', 'Empty name is rejected');
select is(public.complete_registration('Nombre', '', '2000-01-01', 'none', 'local-test-v1', 'local-test-v1'), 'invalid', 'Empty surname is rejected');
select is(public.complete_registration(repeat('a', 101), 'Apellido', '2000-01-01', 'none', 'local-test-v1', 'local-test-v1'), 'invalid', 'Overlong name is rejected');
select is(public.complete_registration('Nombre', 'Apellido', current_date + 2, 'none', 'local-test-v1', 'local-test-v1'), 'invalid', 'Future birth date is rejected');
select is(public.complete_registration('Nombre', 'Apellido', '2000-01-01', 'missing', 'local-test-v1', 'local-test-v1'), 'invalid', 'Unknown faculty is rejected');
select is(public.complete_registration('Nombre', 'Apellido', '2000-01-01', 'none', 'obsolete', 'local-test-v1'), 'documents_changed', 'Obsolete legal version is rejected');
select is(public.complete_registration('Nombre', 'Apellido', '2000-01-01', 'none', 'local-test-v1', 'local-test-v1'), 'completed', 'Valid registration succeeds');
select is(public.complete_registration('Otro', 'Distinto', '2001-01-01', 'none', 'local-test-v1', 'local-test-v1'), 'completed', 'Repeat registration is idempotent');
reset role;
select is((select count(*) from public.profiles p join public.accounts a on a.id=p.account_id where a.auth_user_id='12000000-0000-4000-8000-000000000001'), 1::bigint, 'Exactly one profile exists');
select is((select p.first_name from public.profiles p join public.accounts a on a.id=p.account_id where a.auth_user_id='12000000-0000-4000-8000-000000000001'), 'Nombre', 'Repeat does not overwrite profile');
select is((select count(*) from public.legal_acceptances l join public.accounts a on a.id=l.account_id where a.auth_user_id='12000000-0000-4000-8000-000000000001'), 2::bigint, 'Exactly two legal acceptances exist');
select is((select birth_date from public.accounts where auth_user_id='12000000-0000-4000-8000-000000000001'), '2000-01-01'::date, 'Repeat does not overwrite birth date');
select ok((select onboarding_completed_at is not null from public.accounts where auth_user_id='12000000-0000-4000-8000-000000000001'), 'Completion timestamp is stored');
select * from finish();
rollback;
