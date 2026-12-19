BEGIN;

SELECT plan(35);

SELECT has_schema('auth_hooks', 'Private auth_hooks schema exists');

SELECT ok(
    to_regprocedure(
        'auth_hooks.restrict_signup_to_institutional_email(jsonb)'
    ) IS NOT NULL,
    'Institutional signup hook function exists with the expected signature'
);

SELECT ok(
    has_schema_privilege('supabase_auth_admin', 'auth_hooks', 'USAGE'),
    'supabase_auth_admin can use the auth_hooks schema'
);

SELECT ok(
    has_function_privilege(
        'supabase_auth_admin',
        'auth_hooks.restrict_signup_to_institutional_email(jsonb)',
        'EXECUTE'
    ),
    'supabase_auth_admin can execute the institutional signup hook'
);

SELECT ok(
    NOT has_schema_privilege('anon', 'auth_hooks', 'USAGE'),
    'anon cannot use the auth_hooks schema'
);

SELECT ok(
    NOT has_schema_privilege('authenticated', 'auth_hooks', 'USAGE'),
    'authenticated cannot use the auth_hooks schema'
);

SELECT ok(
    NOT has_schema_privilege('service_role', 'auth_hooks', 'USAGE'),
    'service_role cannot use the auth_hooks schema'
);

SELECT ok(
    NOT has_function_privilege(
        'anon',
        'auth_hooks.restrict_signup_to_institutional_email(jsonb)',
        'EXECUTE'
    ),
    'anon cannot execute the institutional signup hook'
);

SELECT ok(
    NOT has_function_privilege(
        'authenticated',
        'auth_hooks.restrict_signup_to_institutional_email(jsonb)',
        'EXECUTE'
    ),
    'authenticated cannot execute the institutional signup hook'
);

SELECT ok(
    NOT has_function_privilege(
        'service_role',
        'auth_hooks.restrict_signup_to_institutional_email(jsonb)',
        'EXECUTE'
    ),
    'service_role cannot execute the institutional signup hook'
);

SELECT is(
    auth_hooks.restrict_signup_to_institutional_email(payload),
    '{}'::jsonb,
    label
)
FROM (VALUES
    (
        'accepts lowercase institutional address',
        jsonb_build_object(
            'user',
            jsonb_build_object('email', 'estudiante@unmsm.edu.pe')
        )
    ),
    (
        'accepts uppercase institutional domain',
        jsonb_build_object(
            'user',
            jsonb_build_object('email', 'ESTUDIANTE@UNMSM.EDU.PE')
        )
    ),
    (
        'accepts plus-tagged institutional address',
        jsonb_build_object(
            'user',
            jsonb_build_object('email', 'alumna+prueba@unmsm.edu.pe')
        )
    ),
    (
        'accepts 64-octet local part boundary',
        jsonb_build_object(
            'user',
            jsonb_build_object('email', repeat('a', 64) || '@unmsm.edu.pe')
        )
    )
) AS cases(label, payload);

-- Estos casos simulan eventos del hook para comprobar la regla de dominio.
-- El proveedor se ubica en user.app_metadata.provider según el contrato documentado
-- de Before User Created; no prueban la integración real de cada proveedor.
SELECT is(
    auth_hooks.restrict_signup_to_institutional_email(payload),
    '{}'::jsonb,
    label
)
FROM (VALUES
    (
        'accepts institutional email in Google payload',
        jsonb_build_object(
            'user', jsonb_build_object(
                'email', 'estudiante@unmsm.edu.pe',
                'app_metadata', jsonb_build_object('provider', 'google')
            )
        )
    ),
    (
        'accepts institutional email in email payload',
        jsonb_build_object(
            'user', jsonb_build_object(
                'email', 'estudiante@unmsm.edu.pe',
                'app_metadata', jsonb_build_object('provider', 'email')
            )
        )
    )
) AS cases(label, payload);

SELECT is(
    auth_hooks.restrict_signup_to_institutional_email(payload) #>> '{error,http_code}',
    '403',
    label
)
FROM (VALUES
    (
        'rejects personal email in Google payload',
        jsonb_build_object(
            'user', jsonb_build_object(
                'email', 'persona@gmail.com',
                'app_metadata', jsonb_build_object('provider', 'google')
            )
        )
    ),
    (
        'rejects personal email in email payload',
        jsonb_build_object(
            'user', jsonb_build_object(
                'email', 'persona@gmail.com',
                'app_metadata', jsonb_build_object('provider', 'email')
            )
        )
    )
) AS cases(label, payload);

SELECT is(
    auth_hooks.restrict_signup_to_institutional_email(payload) #>> '{error,http_code}',
    '403',
    label
)
FROM (VALUES
    (
        'rejects unrelated domain',
        jsonb_build_object(
            'user',
            jsonb_build_object('email', 'estudiante@gmail.com')
        )
    ),
    (
        'rejects unauthorized subdomain',
        jsonb_build_object(
            'user',
            jsonb_build_object('email', 'estudiante@facultad.unmsm.edu.pe')
        )
    ),
    (
        'rejects domain with extra suffix',
        jsonb_build_object(
            'user',
            jsonb_build_object('email', 'estudiante@unmsm.edu.pe.example')
        )
    ),
    (
        'rejects domain containing institutional text as prefix',
        jsonb_build_object(
            'user',
            jsonb_build_object('email', 'estudiante@notunmsm.edu.pe')
        )
    ),
    (
        'rejects lookalike top-level domain',
        jsonb_build_object(
            'user',
            jsonb_build_object('email', 'estudiante@unmsm.edu.co')
        )
    )
) AS cases(label, payload);

SELECT is(
    auth_hooks.restrict_signup_to_institutional_email(payload) #>> '{error,http_code}',
    '403',
    label
)
FROM (VALUES
    (
        'rejects empty email',
        jsonb_build_object(
            'user',
            jsonb_build_object('email', '')
        )
    ),
    (
        'rejects missing email key',
        '{"user": {}}'::jsonb
    ),
    (
        'rejects null email',
        '{"user": {"email": null}}'::jsonb
    ),
    (
        'rejects non-string email',
        '{"user": {"email": 123}}'::jsonb
    ),
    (
        'rejects address without at-sign',
        jsonb_build_object(
            'user',
            jsonb_build_object('email', 'estudiante.unmsm.edu.pe')
        )
    ),
    (
        'rejects address with multiple at-signs',
        jsonb_build_object(
            'user',
            jsonb_build_object('email', 'estudiante@facultad@unmsm.edu.pe')
        )
    ),
    (
        'rejects address containing surrounding spaces',
        jsonb_build_object(
            'user',
            jsonb_build_object('email', ' estudiante@unmsm.edu.pe ')
        )
    ),
    (
        'rejects empty local part',
        jsonb_build_object(
            'user',
            jsonb_build_object('email', '@unmsm.edu.pe')
        )
    ),
    (
        'rejects local part starting with a dot',
        jsonb_build_object(
            'user',
            jsonb_build_object('email', '.estudiante@unmsm.edu.pe')
        )
    ),
    (
        'rejects consecutive dots in local part',
        jsonb_build_object(
            'user',
            jsonb_build_object('email', 'est..udiante@unmsm.edu.pe')
        )
    ),
    (
        'rejects 65-octet local part',
        jsonb_build_object(
            'user',
            jsonb_build_object('email', repeat('a', 65) || '@unmsm.edu.pe')
        )
    )
) AS cases(label, payload);

SELECT is(
    auth_hooks.restrict_signup_to_institutional_email(
        '{"user": {"email": "persona@gmail.com"}}'::jsonb
    ) #>> '{error,message}',
    'El registro requiere un correo institucional @unmsm.edu.pe.',
    'rejected signup returns the institutional email policy message'
);

SELECT * FROM finish();

ROLLBACK;
