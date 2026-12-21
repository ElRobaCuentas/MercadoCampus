begin;
select plan(12);

select ok(has_function_privilege('mc_institutional_writer', 'registration_private.record_oauth(uuid,uuid,text,text)', 'execute'), 'Writer can record a verified Google exchange');
select ok(not has_function_privilege('authenticated', 'registration_private.record_oauth(uuid,uuid,text,text)', 'execute'), 'API cannot record a verified Google exchange');
select ok(not has_function_privilege('anon', 'registration_private.record_oauth(uuid,uuid,text,text)', 'execute'), 'Anonymous role cannot record a verified Google exchange');

insert into auth.users(id, email, email_confirmed_at) values
    ('11000000-0000-4000-8000-000000000099', 'oauth-test@unmsm.edu.pe', now()),
    ('11000000-0000-4000-8000-000000000098', 'oauth-test@example.com', now());
insert into auth.identities(provider_id, user_id, provider, identity_data, created_at, updated_at) values
    ('google-sub-unmsm', '11000000-0000-4000-8000-000000000099', 'google',
        '{"iss":"https://accounts.google.com","sub":"google-sub-unmsm","email":"oauth-test@unmsm.edu.pe","email_verified":true,"custom_claims":{"hd":"unmsm.edu.pe"}}', now(), now()),
    ('google-sub-external', '11000000-0000-4000-8000-000000000098', 'google',
        '{"iss":"https://accounts.google.com","sub":"google-sub-external","email":"oauth-test@example.com","email_verified":true,"custom_claims":{"hd":"example.com"}}', now(), now());
insert into auth.sessions(id, user_id) values
    ('21000000-0000-4000-8000-000000000091', '11000000-0000-4000-8000-000000000099'),
    ('21000000-0000-4000-8000-000000000092', '11000000-0000-4000-8000-000000000099'),
    ('21000000-0000-4000-8000-000000000093', '11000000-0000-4000-8000-000000000099'),
    ('21000000-0000-4000-8000-000000000094', '11000000-0000-4000-8000-000000000099'),
    ('21000000-0000-4000-8000-000000000095', '11000000-0000-4000-8000-000000000098');
insert into auth.mfa_amr_claims(id, session_id, authentication_method, created_at, updated_at) values
    ('31000000-0000-4000-8000-000000000091', '21000000-0000-4000-8000-000000000091', 'oauth', now() - interval '1 day', now()),
    ('31000000-0000-4000-8000-000000000092', '21000000-0000-4000-8000-000000000092', 'oauth', now(), now()),
    ('31000000-0000-4000-8000-000000000093', '21000000-0000-4000-8000-000000000093', 'otp', now(), now()),
    ('31000000-0000-4000-8000-000000000094', '21000000-0000-4000-8000-000000000094', 'oauth', now(), now()),
    ('31000000-0000-4000-8000-000000000095', '21000000-0000-4000-8000-000000000095', 'oauth', now(), now());

select ok(registration_private.record_oauth('11000000-0000-4000-8000-000000000099', '21000000-0000-4000-8000-000000000092', 'oauth-test@unmsm.edu.pe', 'google-sub-unmsm'), 'Verified Google exchange records a current timestamp');
select is((select institutional_verified_at from public.accounts where auth_user_id = '11000000-0000-4000-8000-000000000099'), (select created_at from auth.mfa_amr_claims where session_id = '21000000-0000-4000-8000-000000000092'), 'Recorded timestamp comes from the OAuth session method');
select ok(registration_private.record_oauth('11000000-0000-4000-8000-000000000099', '21000000-0000-4000-8000-000000000091', 'oauth-test@unmsm.edu.pe', 'google-sub-unmsm'), 'Older verified exchange is an accepted no-op');
select is((select institutional_verified_at from public.accounts where auth_user_id = '11000000-0000-4000-8000-000000000099'), (select created_at from auth.mfa_amr_claims where session_id = '21000000-0000-4000-8000-000000000092'), 'Newest original timestamp is preserved');
select ok(not registration_private.record_oauth('11000000-0000-4000-8000-000000000099', '21000000-0000-4000-8000-000000000093', 'oauth-test@unmsm.edu.pe', 'google-sub-unmsm'), 'OTP session cannot record a Google exchange');
select ok(not registration_private.record_oauth('11000000-0000-4000-8000-000000000099', '21000000-0000-4000-8000-000000000094', 'oauth-test@unmsm.edu.pe', 'google-sub-other'), 'Provider subject must match the linked Google identity');
select ok(not registration_private.record_oauth('11000000-0000-4000-8000-000000000098', '21000000-0000-4000-8000-000000000095', 'oauth-test@example.com', 'google-sub-external'), 'Non-institutional accounts are rejected');
update auth.mfa_amr_claims set created_at = now() + interval '1 day' where session_id = '21000000-0000-4000-8000-000000000094';
select ok(not registration_private.record_oauth('11000000-0000-4000-8000-000000000099', '21000000-0000-4000-8000-000000000094', 'oauth-test@unmsm.edu.pe', 'google-sub-unmsm'), 'Future Google evidence is rejected');

delete from auth.sessions where id = '21000000-0000-4000-8000-000000000094';
select ok(not registration_private.record_oauth('11000000-0000-4000-8000-000000000099', '21000000-0000-4000-8000-000000000094', 'oauth-test@unmsm.edu.pe', 'google-sub-unmsm'), 'Deleted session cannot record a Google exchange');
select * from finish();
rollback;
