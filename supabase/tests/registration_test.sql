begin;
select plan(16);

select ok(not has_column_privilege('authenticated', 'public.accounts', 'birth_date', 'select'), 'API cannot read birth dates');
select ok(not has_column_privilege('authenticated', 'public.accounts', 'institutional_verified_at', 'update'), 'API cannot extend eligibility');
select ok(not has_column_privilege('authenticated', 'public.accounts', 'institutional_verified_email', 'select'), 'API cannot read attested email');
select ok(not has_table_privilege('authenticated', 'public.profiles', 'select,insert,update,delete'), 'Profile table is not exposed');
select ok(not has_table_privilege('authenticated', 'public.legal_acceptances', 'select,insert,update,delete'), 'Legal evidence is not exposed');
select ok(not has_function_privilege('authenticated', 'registration_private.record_otp(uuid,uuid,text)', 'execute'), 'Client cannot record an auth event');
select ok(not has_function_privilege('anon', 'public.complete_registration(text,text,date,text,text,text)', 'execute'), 'Anonymous registration RPC is closed');
select ok(not has_table_privilege('mc_institutional_writer', 'public.accounts', 'insert,update,delete'), 'Writer cannot write accounts directly');

insert into auth.users(id, email, email_confirmed_at) values ('10000000-0000-4000-8000-000000000099', 'registration-test@unmsm.edu.pe', now());
insert into auth.sessions(id, user_id) values
    ('20000000-0000-4000-8000-000000000098', '10000000-0000-4000-8000-000000000099'),
    ('20000000-0000-4000-8000-000000000099', '10000000-0000-4000-8000-000000000099');
insert into auth.mfa_amr_claims(id, session_id, authentication_method, created_at, updated_at) values
    ('30000000-0000-4000-8000-000000000098', '20000000-0000-4000-8000-000000000098', 'otp', now() - interval '1 day', now()),
    ('30000000-0000-4000-8000-000000000099', '20000000-0000-4000-8000-000000000099', 'otp', now(), now());

select ok(registration_private.record_otp('10000000-0000-4000-8000-000000000099', '20000000-0000-4000-8000-000000000099', 'registration-test@unmsm.edu.pe'), 'Writer records a real session method');
select ok(registration_private.record_otp('10000000-0000-4000-8000-000000000099', '20000000-0000-4000-8000-000000000098', 'registration-test@unmsm.edu.pe'), 'Older event is an accepted no-op');
select ok(not registration_private.record_otp('10000000-0000-4000-8000-000000000099', '20000000-0000-4000-8000-000000000098', 'other@unmsm.edu.pe'), 'Mismatched evidence is rejected');
select is((select institutional_verified_at from public.accounts where auth_user_id = '10000000-0000-4000-8000-000000000099'), now(), 'Newest original timestamp is preserved');
set local role authenticated;
set local request.jwt.claims = '{"sub":"10000000-0000-4000-8000-000000000099","email":"registration-test@unmsm.edu.pe","session_id":"20000000-0000-4000-8000-000000000098"}';
select ok((select session_live and institutional_current from public.registration_access()), 'Older live session reads newer account verification');
reset role;
update public.accounts set institutional_verified_at = now() - interval '2160 hours' where auth_user_id = '10000000-0000-4000-8000-000000000099';

set local role authenticated;
set local request.jwt.claims = '{"sub":"10000000-0000-4000-8000-000000000099","email":"registration-test@unmsm.edu.pe","session_id":"20000000-0000-4000-8000-000000000098"}';
select ok(not (select institutional_current from public.registration_access()), 'Verification is expired at the 90-day boundary');
select is(public.complete_registration('Prueba', 'Local', '2000-01-01', 'none', 'local-test-v1', 'local-test-v1'), 'denied', 'Expired eligibility cannot finalize');
reset role;

delete from auth.sessions where id = '20000000-0000-4000-8000-000000000098';
set local role authenticated;
select ok(not (select session_live from public.registration_access()), 'Deleted session is not live');
reset role;
select * from finish();
rollback;
