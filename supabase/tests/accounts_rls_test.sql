BEGIN;

SELECT plan(21);

INSERT INTO auth.users (id, email) VALUES
    ('20000000-0000-4000-8000-000000000001', 'rls-incomplete@unmsm.edu.pe'),
    ('20000000-0000-4000-8000-000000000002', 'rls-active@unmsm.edu.pe'),
    ('20000000-0000-4000-8000-000000000003', 'rls-restricted@unmsm.edu.pe'),
    ('20000000-0000-4000-8000-000000000004', 'rls-suspended@unmsm.edu.pe'),
    ('20000000-0000-4000-8000-000000000005', 'rls-deactivated@unmsm.edu.pe'),
    ('20000000-0000-4000-8000-000000000006', 'rls-without-account@unmsm.edu.pe');

INSERT INTO public.accounts (auth_user_id, onboarding_completed_at, participation_status, deactivated_at) VALUES
    ('20000000-0000-4000-8000-000000000001', NULL, 'active', NULL),
    ('20000000-0000-4000-8000-000000000002', now(), 'active', NULL),
    ('20000000-0000-4000-8000-000000000003', now(), 'restricted', NULL),
    ('20000000-0000-4000-8000-000000000004', NULL, 'suspended', now()),
    ('20000000-0000-4000-8000-000000000005', now(), 'active', now());

-- Privilegios efectivos, incluidas las posibles concesiones heredadas.
SELECT is(
    ARRAY(
        SELECT attname::text COLLATE "C" FROM pg_attribute
        WHERE attrelid = 'public.accounts'::regclass AND attnum > 0 AND NOT attisdropped
          AND has_column_privilege('authenticated', attrelid, attnum, 'SELECT')
        ORDER BY attname
    ),
    ARRAY['deactivated_at', 'onboarding_completed_at', 'participation_status'],
    'Authenticated can read exactly the three account state columns'
);
SELECT ok(
    NOT has_table_privilege(role_name, 'public.accounts', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN')
    AND NOT has_any_column_privilege(role_name, 'public.accounts', 'INSERT, UPDATE, REFERENCES, SELECT WITH GRANT OPTION')
    AND (role_name = 'authenticated' OR NOT has_any_column_privilege(role_name, 'public.accounts', 'SELECT')),
    format('%s has no additional direct table or column privileges', role_name)
)
FROM (VALUES ('anon'), ('authenticated'), ('service_role')) AS roles(role_name);

SET LOCAL ROLE anon;
SELECT throws_ok('SELECT participation_status FROM public.accounts', '42501', NULL, 'Anonymous reads are denied');
SELECT throws_ok('INSERT INTO public.accounts DEFAULT VALUES', '42501', NULL, 'Anonymous inserts are denied');
RESET ROLE;

SET LOCAL ROLE service_role;
SELECT throws_ok('SELECT participation_status FROM public.accounts', '42501', NULL, 'Service role has no direct read grant');
RESET ROLE;

SET LOCAL ROLE authenticated;

-- La consulta deliberadamente no filtra por identidad: solo RLS delimita las filas.
SET LOCAL request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000001","role":"authenticated"}';
SELECT results_eq(
    $$SELECT participation_status, onboarding_completed_at IS NOT NULL, deactivated_at IS NOT NULL FROM public.accounts$$,
    $$VALUES ('active'::text, false, false)$$,
    'Incomplete account can read its own state and no other rows'
);

SET LOCAL request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000002","role":"authenticated"}';
SELECT results_eq(
    $$SELECT participation_status, onboarding_completed_at IS NOT NULL, deactivated_at IS NOT NULL FROM public.accounts$$,
    $$VALUES ('active'::text, true, false)$$,
    'Active account can read its own state and no other rows'
);
SELECT is_empty(
    $$SELECT participation_status FROM public.accounts WHERE participation_status = 'restricted'$$,
    'Filtering for a known foreign account state does not expose its row'
);
SELECT throws_ok('SELECT * FROM public.accounts', '42501', NULL, 'Authenticated callers cannot select internal identifiers');

SET LOCAL request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000003","role":"authenticated"}';
SELECT results_eq(
    $$SELECT participation_status, onboarding_completed_at IS NOT NULL, deactivated_at IS NOT NULL FROM public.accounts$$,
    $$VALUES ('restricted'::text, true, false)$$,
    'Restricted account can read its own state and no other rows'
);

SET LOCAL request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000004","role":"authenticated"}';
SELECT results_eq(
    $$SELECT participation_status, onboarding_completed_at IS NOT NULL, deactivated_at IS NOT NULL FROM public.accounts$$,
    $$VALUES ('suspended'::text, false, true)$$,
    'Suspension does not block reading own state even with incomplete onboarding and deactivation'
);
SELECT throws_ok(
    $$UPDATE public.accounts SET participation_status = 'active' WHERE participation_status = 'suspended'$$,
    '42501', NULL, 'Authenticated callers cannot clear their own suspension'
);
SELECT throws_ok(
    $$UPDATE public.accounts SET onboarding_completed_at = now() WHERE onboarding_completed_at IS NULL$$,
    '42501', NULL, 'Authenticated callers cannot complete onboarding directly'
);
SELECT throws_ok(
    $$UPDATE public.accounts SET deactivated_at = NULL WHERE deactivated_at IS NOT NULL$$,
    '42501', NULL, 'Authenticated callers cannot clear their own deactivation'
);
SELECT throws_ok('DELETE FROM public.accounts', '42501', NULL, 'Authenticated deletes are denied');

SET LOCAL request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000005","role":"authenticated"}';
SELECT results_eq(
    $$SELECT participation_status, onboarding_completed_at IS NOT NULL, deactivated_at IS NOT NULL FROM public.accounts$$,
    $$VALUES ('active'::text, true, true)$$,
    'Voluntarily deactivated account can read its own state and no other rows'
);

SET LOCAL request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000006","role":"authenticated"}';
SELECT is_empty('SELECT participation_status FROM public.accounts', 'A valid Auth identity without an account sees no rows');
SELECT throws_ok(
    $$INSERT INTO public.accounts (auth_user_id) VALUES (auth.uid())$$,
    '42501', NULL, 'Authenticated callers cannot create their own account directly'
);

SET LOCAL request.jwt.claims = '{"role":"authenticated"}';
SELECT is_empty('SELECT participation_status FROM public.accounts', 'The role alone cannot read any rows without a subject');
RESET ROLE;

SELECT * FROM finish();

ROLLBACK;
