-- Registra la vigencia institucional tras un intercambio PKCE de Google verificado contra userinfo.
create function registration_private.record_oauth(p_user uuid, p_session uuid, p_email text, p_provider_id text)
returns boolean language plpgsql security definer set search_path = pg_catalog, pg_temp
as $$
declare event_at timestamptz;
begin
    select m.created_at into event_at from auth.mfa_amr_claims m
        join auth.sessions s on s.id = m.session_id
        join auth.users u on u.id = s.user_id
        where s.id = p_session and u.id = p_user and u.email = p_email
            and u.email ~ '^[^@[:space:]]+@unmsm[.]edu[.]pe$' and u.email_confirmed_at is not null
            and not u.is_anonymous and m.authentication_method = 'oauth'
            and exists (select from auth.identities i where i.user_id = u.id and i.provider = 'google'
                and i.provider_id = p_provider_id
                and i.identity_data->>'email' = p_email
                and i.identity_data->'email_verified' = 'true'::jsonb
                and i.identity_data#>>'{custom_claims,hd}' = 'unmsm.edu.pe')
            and registration_private.live_session(p_user, p_session);
    if not found or event_at > statement_timestamp() then return false; end if;
    insert into public.accounts as a (auth_user_id, institutional_verified_at, institutional_verified_email)
        values (p_user, event_at, p_email)
        on conflict (auth_user_id) do update set institutional_verified_at = excluded.institutional_verified_at,
            institutional_verified_email = excluded.institutional_verified_email
        where a.institutional_verified_at is null or a.institutional_verified_at < excluded.institutional_verified_at;
    return true;
end;
$$;
revoke execute on function registration_private.record_oauth(uuid, uuid, text, text) from public, anon, authenticated, service_role;
grant execute on function registration_private.record_oauth(uuid, uuid, text, text) to mc_institutional_writer;
