BEGIN;

SELECT plan(9);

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

SELECT * FROM finish();

ROLLBACK;
