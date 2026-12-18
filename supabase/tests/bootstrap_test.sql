BEGIN;

SELECT plan(4);

SELECT is(
    2 + 2,
    4,
    'PostgreSQL executes SQL expressions correctly'
);

SELECT has_schema('public', 'Public schema exists');
SELECT has_schema('auth', 'Supabase Auth schema exists');
SELECT has_schema('storage', 'Supabase Storage schema exists');

SELECT * FROM finish();

ROLLBACK;
