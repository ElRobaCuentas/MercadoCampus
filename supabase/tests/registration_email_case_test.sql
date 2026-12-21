begin;
select plan(12);
insert into auth.users(id,email,email_confirmed_at) values
    ('13000000-0000-4000-8000-000000000001','MiXeD@UNMSM.EDU.PE',now()),
    ('13000000-0000-4000-8000-000000000002','GoOgLe@unmsm.edu.pe',now());
insert into auth.sessions(id,user_id) values
    ('23000000-0000-4000-8000-000000000001','13000000-0000-4000-8000-000000000001'),
    ('23000000-0000-4000-8000-000000000002','13000000-0000-4000-8000-000000000002');
insert into auth.mfa_amr_claims(id,session_id,authentication_method,created_at,updated_at) values
    ('33000000-0000-4000-8000-000000000001','23000000-0000-4000-8000-000000000001','otp',now(),now()),
    ('33000000-0000-4000-8000-000000000002','23000000-0000-4000-8000-000000000002','oauth',now(),now());
insert into auth.identities(provider_id,user_id,provider,identity_data,created_at,updated_at) values
    ('google-fixture','13000000-0000-4000-8000-000000000002','google',
     '{"email":"GOOGLE@UNMSM.EDU.PE","email_verified":true,"custom_claims":{"hd":"unmsm.edu.pe"}}',now(),now());
select ok(registration_private.record_otp('13000000-0000-4000-8000-000000000001','23000000-0000-4000-8000-000000000001','mixed@unmsm.edu.pe'), 'OTP accepts case differences');
select ok(registration_private.record_oauth('13000000-0000-4000-8000-000000000002','23000000-0000-4000-8000-000000000002','google@UNMSM.edu.pe','google-fixture'), 'Google accepts case differences across identity and user');
select ok(not registration_private.record_otp('13000000-0000-4000-8000-000000000001','23000000-0000-4000-8000-000000000001','other@unmsm.edu.pe'), 'Different OTP email is rejected');
select ok(not registration_private.record_oauth('13000000-0000-4000-8000-000000000002','23000000-0000-4000-8000-000000000002','other@unmsm.edu.pe','google-fixture'), 'Different Google email is rejected');
select is((select institutional_verified_email from public.accounts where auth_user_id='13000000-0000-4000-8000-000000000002'),'google@unmsm.edu.pe','New attestation uses normalized email');
-- Simula una constancia anterior guardada con mayúsculas, sin migrar sus datos.
update public.accounts set institutional_verified_email='MiXeD@UNMSM.EDU.PE' where auth_user_id='13000000-0000-4000-8000-000000000001';
set local role authenticated;
set local request.jwt.claims = '{"sub":"13000000-0000-4000-8000-000000000001","email":"MIXED@unmsm.edu.pe","session_id":"23000000-0000-4000-8000-000000000001"}';
select ok((select institutional_current from public.registration_access()), 'OTP JWT case matches existing attestation');
select is(public.complete_registration('Prueba','OTP','2000-01-01','none','local-test-v1','local-test-v1'),'completed','OTP registration accepts mixed-case JWT and Auth email');
set local request.jwt.claims = '{"sub":"13000000-0000-4000-8000-000000000002","email":"Google@UNMSM.edu.pe","session_id":"23000000-0000-4000-8000-000000000002"}';
select ok((select institutional_current from public.registration_access()), 'Google JWT case matches existing attestation');
select is(public.complete_registration('Prueba','Google','2000-01-01','none','local-test-v1','local-test-v1'),'completed','Google registration accepts identity and JWT case differences');
set local request.jwt.claims = '{"sub":"13000000-0000-4000-8000-000000000002","email":"different@unmsm.edu.pe","session_id":"23000000-0000-4000-8000-000000000002"}';
select ok(not (select institutional_current from public.registration_access()), 'Different JWT email is not current');
select is(public.complete_registration('Otro','Nombre','2000-01-01','none','local-test-v1','local-test-v1'),'denied','Different JWT email cannot register');
reset role;
select ok(not has_function_privilege('authenticated','registration_private.institutional_email(text)','execute'), 'Normalizer is not executable by API clients');
select * from finish();
rollback;
