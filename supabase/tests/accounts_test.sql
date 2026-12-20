BEGIN;

SELECT plan(20);

INSERT INTO auth.users (id, email) VALUES
    ('10000000-0000-4000-8000-000000000001', 'account-fixture-one@unmsm.edu.pe'),
    ('10000000-0000-4000-8000-000000000002', 'account-fixture-two@unmsm.edu.pe');

INSERT INTO public.accounts (auth_user_id) VALUES
    ('10000000-0000-4000-8000-000000000001');

SELECT results_eq(
    $$SELECT id IS NOT NULL, participation_status, onboarding_completed_at, deactivated_at
      FROM public.accounts WHERE auth_user_id = '10000000-0000-4000-8000-000000000001'$$,
    $$VALUES (true, 'active'::text, NULL::timestamptz, NULL::timestamptz)$$,
    'New account gets a generated ID and starts without completed onboarding or deactivation'
);

SELECT throws_ok(
    $$INSERT INTO public.accounts (auth_user_id) VALUES ('10000000-0000-4000-8000-000000000001')$$,
    '23505', NULL, 'An Auth UUID cannot have a second account'
);
SELECT throws_ok(
    $$INSERT INTO public.accounts (auth_user_id) VALUES ('10000000-0000-4000-8000-000000000003')$$,
    '23503', NULL, 'An account cannot reference a missing Auth identity'
);
SELECT throws_ok(
    $$INSERT INTO public.accounts (auth_user_id) VALUES (NULL)$$,
    '23502', NULL, 'An account requires an Auth identity'
);

INSERT INTO public.accounts (auth_user_id, participation_status, onboarding_completed_at)
VALUES ('10000000-0000-4000-8000-000000000002', 'restricted', now());

SELECT throws_ok(
    $$UPDATE public.accounts SET participation_status = 'deactivated'
      WHERE auth_user_id = '10000000-0000-4000-8000-000000000002'$$,
    '23514', NULL, 'Deactivation is not a participation status'
);
SELECT throws_ok(
    $$UPDATE public.accounts SET participation_status = NULL
      WHERE auth_user_id = '10000000-0000-4000-8000-000000000002'$$,
    '23502', NULL, 'Participation status cannot be null'
);

UPDATE public.accounts SET participation_status = 'suspended', deactivated_at = now()
WHERE auth_user_id IN (
    '10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002'
);
SELECT results_eq(
    $$SELECT participation_status, onboarding_completed_at IS NOT NULL, deactivated_at IS NOT NULL
      FROM public.accounts WHERE auth_user_id IN (
          '10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002'
      ) ORDER BY auth_user_id$$,
    $$VALUES ('suspended'::text, false, true), ('suspended'::text, true, true)$$,
    'Suspension, onboarding completion and voluntary deactivation can be recorded independently'
);

SELECT throws_ok(
    $$DELETE FROM auth.users WHERE id = '10000000-0000-4000-8000-000000000001'$$,
    '23503', NULL, 'Deleting an Auth identity cannot silently delete or orphan its account'
);
SELECT ok(
    (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.accounts'::regclass),
    'Accounts has RLS enabled'
);
SELECT is_empty(
    $$SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = 'accounts'$$,
    'No initial RLS policies allow access'
);

SELECT ok(
    NOT has_table_privilege(role_name, 'public.accounts', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
    AND NOT has_any_column_privilege(role_name, 'public.accounts', 'SELECT, INSERT, UPDATE, REFERENCES'),
    format('%s has no direct table or column access', role_name)
)
FROM (VALUES ('anon'), ('authenticated'), ('service_role')) AS roles(role_name);

SET LOCAL ROLE anon;
SELECT throws_ok('SELECT id FROM public.accounts', '42501', NULL, 'Anonymous reads are denied');
SELECT throws_ok('INSERT INTO public.accounts DEFAULT VALUES', '42501', NULL, 'Anonymous inserts are denied');
RESET ROLE;

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '10000000-0000-4000-8000-000000000001';
SELECT throws_ok(
    $$SELECT * FROM public.accounts WHERE auth_user_id = auth.uid()$$,
    '42501', NULL, 'Authenticated callers cannot read even their own account directly'
);
SELECT throws_ok(
    $$UPDATE public.accounts SET participation_status = 'active' WHERE auth_user_id = auth.uid()$$,
    '42501', NULL, 'Authenticated callers cannot clear their own suspension'
);
SELECT throws_ok(
    $$UPDATE public.accounts SET onboarding_completed_at = now(), deactivated_at = NULL$$,
    '42501', NULL, 'Authenticated callers cannot complete onboarding or clear deactivation directly'
);
SELECT throws_ok(
    $$INSERT INTO public.accounts (auth_user_id) VALUES (auth.uid())$$,
    '42501', NULL, 'Authenticated callers cannot create an account directly'
);
SELECT throws_ok('DELETE FROM public.accounts', '42501', NULL, 'Authenticated deletes are denied');
RESET ROLE;

SELECT * FROM finish();

ROLLBACK;
