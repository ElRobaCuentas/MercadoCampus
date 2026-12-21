-- Avance para entornos con G1-05 ya aplicado; no modifica filas ni credenciales.
create or replace function registration_private.institutional_email(value text)
returns text language sql immutable strict set search_path = pg_catalog, pg_temp
as $$
    select case
        when btrim(value) collate "C" ~* $email$\A[a-z0-9!#$%&'*+/=?^_`{|}~-]+([.][a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@unmsm[.]edu[.]pe\Z$email$
            and position('@' in btrim(value)) <= 65
        then lower(btrim(value) collate "C")
        else null
    end
$$;
revoke all on function registration_private.institutional_email(text) from public, anon, authenticated, service_role;

create or replace function public.registration_access()
returns table (session_live boolean, institutional_current boolean)
language sql stable security definer set search_path = pg_catalog, pg_temp
as $$
    select registration_private.live_session(auth.uid(), (auth.jwt()->>'session_id')::uuid),
        coalesce((select a.institutional_verified_at <= statement_timestamp()
            and a.institutional_verified_at > statement_timestamp() - interval '2160 hours'
            from public.accounts a where a.auth_user_id = auth.uid()
                and registration_private.institutional_email(a.institutional_verified_email) =
                    registration_private.institutional_email(auth.jwt()->>'email')), false)
$$;

create or replace function registration_private.record_otp(p_user uuid, p_session uuid, p_email text)
returns boolean language plpgsql security definer set search_path = pg_catalog, pg_temp
as $$
declare event_at timestamptz; normalized text := registration_private.institutional_email(p_email);
begin
    select m.created_at into event_at from auth.mfa_amr_claims m
        join auth.sessions s on s.id = m.session_id
        join auth.users u on u.id = s.user_id
        where s.id = p_session and u.id = p_user and normalized is not null
            and registration_private.institutional_email(u.email) = normalized and u.email_confirmed_at is not null
            and not u.is_anonymous and m.authentication_method = 'otp'
            and registration_private.live_session(p_user, p_session);
    if not found or event_at > statement_timestamp() then return false; end if;
    insert into public.accounts as a (auth_user_id, institutional_verified_at, institutional_verified_email)
        values (p_user, event_at, normalized)
        on conflict (auth_user_id) do update set institutional_verified_at = excluded.institutional_verified_at,
            institutional_verified_email = excluded.institutional_verified_email
        where a.institutional_verified_at is null or a.institutional_verified_at < excluded.institutional_verified_at;
    return true;
end;
$$;

create or replace function registration_private.record_oauth(p_user uuid, p_session uuid, p_email text, p_provider_id text)
returns boolean language plpgsql security definer set search_path = pg_catalog, pg_temp
as $$
declare event_at timestamptz; normalized text := registration_private.institutional_email(p_email);
begin
    select m.created_at into event_at from auth.mfa_amr_claims m
        join auth.sessions s on s.id = m.session_id
        join auth.users u on u.id = s.user_id
        where s.id = p_session and u.id = p_user and normalized is not null
            and registration_private.institutional_email(u.email) = normalized and u.email_confirmed_at is not null
            and not u.is_anonymous and m.authentication_method = 'oauth'
            and exists (select from auth.identities i where i.user_id = u.id and i.provider = 'google'
                and i.provider_id = p_provider_id
                and registration_private.institutional_email(i.identity_data->>'email') = normalized
                and i.identity_data->'email_verified' = 'true'::jsonb
                and i.identity_data#>>'{custom_claims,hd}' = 'unmsm.edu.pe')
            and registration_private.live_session(p_user, p_session);
    if not found or event_at > statement_timestamp() then return false; end if;
    insert into public.accounts as a (auth_user_id, institutional_verified_at, institutional_verified_email)
        values (p_user, event_at, normalized)
        on conflict (auth_user_id) do update set institutional_verified_at = excluded.institutional_verified_at,
            institutional_verified_email = excluded.institutional_verified_email
        where a.institutional_verified_at is null or a.institutional_verified_at < excluded.institutional_verified_at;
    return true;
end;
$$;

create or replace function public.complete_registration(
    p_first_name text, p_last_name text, p_birth_date date, p_faculty_id text,
    p_terms_version text, p_privacy_version text
) returns text language plpgsql security definer set search_path = pg_catalog, pg_temp
as $$
declare
    account public.accounts%rowtype;
    docs integer;
    v_email text := registration_private.institutional_email(auth.jwt()->>'email');
begin
    if v_email is null or not registration_private.live_session(auth.uid(), (auth.jwt()->>'session_id')::uuid)
        or not exists (select from auth.users u where u.id = auth.uid()
            and registration_private.institutional_email(u.email) = v_email
            and u.email_confirmed_at is not null and not u.is_anonymous)
        or (select count(*) from auth.mfa_amr_claims m where m.session_id = (auth.jwt()->>'session_id')::uuid) <> 1
        or not exists (select from auth.mfa_amr_claims m
            where m.session_id = (auth.jwt()->>'session_id')::uuid and (m.authentication_method = 'otp'
                or (m.authentication_method = 'oauth' and exists (select from auth.identities i
                    where i.user_id = auth.uid() and i.provider = 'google'
                        and registration_private.institutional_email(i.identity_data->>'email') = v_email
                        and i.identity_data->'email_verified' = 'true'::jsonb
                        and i.identity_data#>>'{custom_claims,hd}' = 'unmsm.edu.pe')))) then
        return 'denied';
    end if;
    select * into account from public.accounts a where a.auth_user_id = auth.uid() for update;
    if not found or account.participation_status = 'suspended' or account.deactivated_at is not null
        or account.institutional_verified_at is null or account.institutional_verified_at > statement_timestamp()
        or registration_private.institutional_email(account.institutional_verified_email) is distinct from v_email
        or account.institutional_verified_at <= statement_timestamp() - interval '2160 hours' then
        return 'denied';
    end if;
    if account.onboarding_completed_at is not null then return 'completed'; end if;
    if p_birth_date is null or not isfinite(p_birth_date) or p_birth_date > (statement_timestamp() at time zone 'America/Lima')::date
        or p_first_name is null or p_last_name is null
        or char_length(btrim(p_first_name)) not between 1 and 100 or char_length(btrim(p_last_name)) not between 1 and 100
        or p_first_name !~ '[^[:space:][:cntrl:]]' or p_last_name !~ '[^[:space:][:cntrl:]]'
        or p_first_name ~ '[[:cntrl:]]' or p_last_name ~ '[[:cntrl:]]'
        or not exists (select from public.faculties where id = p_faculty_id) then
        return 'invalid';
    end if;
    perform 1 from registration_private.legal_documents d
        where d.is_current and ((d.kind = 'terms' and d.version = p_terms_version)
            or (d.kind = 'privacy' and d.version = p_privacy_version)) for share;
    get diagnostics docs = row_count;
    if docs <> 2 then return 'documents_changed'; end if;
    insert into public.profiles (account_id, first_name, last_name, faculty_id)
        values (account.id, btrim(p_first_name), btrim(p_last_name), p_faculty_id);
    insert into public.legal_acceptances (account_id, kind, version)
        values (account.id, 'terms', p_terms_version), (account.id, 'privacy', p_privacy_version);
    update public.accounts set birth_date = p_birth_date, onboarding_completed_at = statement_timestamp()
        where id = account.id;
    return 'completed';
end;
$$;
