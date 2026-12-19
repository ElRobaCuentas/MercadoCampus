create schema auth_hooks;

revoke all on schema auth_hooks
    from public, anon, authenticated, service_role;

create function auth_hooks.restrict_signup_to_institutional_email(event jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = pg_catalog
as $$
declare
    email_address text := event #>> '{user,email}';
begin
    if jsonb_typeof(event #> '{user,email}') = 'string'
        and octet_length(split_part(email_address, '@', 1)) <= 64
        and (email_address collate "C") ~*
            $email$\A[a-z0-9!#$%&'*+/=?^_`{|}~-]+([.][a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@unmsm[.]edu[.]pe\Z$email$
    then
        return '{}'::jsonb;
    end if;

    return jsonb_build_object(
        'error', jsonb_build_object(
            'http_code', 403,
            'message', 'El registro requiere un correo institucional @unmsm.edu.pe.'
        )
    );
end;
$$;

revoke all on function auth_hooks.restrict_signup_to_institutional_email(jsonb)
    from public, anon, authenticated, service_role;

grant usage on schema auth_hooks to supabase_auth_admin;
grant execute on function auth_hooks.restrict_signup_to_institutional_email(jsonb)
    to supabase_auth_admin;
