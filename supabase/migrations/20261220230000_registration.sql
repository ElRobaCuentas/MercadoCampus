alter table public.accounts
    add column birth_date date,
    add column institutional_verified_at timestamptz,
    add column institutional_verified_email text;

create schema registration_private;
revoke all on schema registration_private from public, anon, authenticated, service_role;

create table public.faculties (
    id text primary key,
    name text not null unique,
    display_order integer not null unique
);

-- https://www.unmsm.edu.pe/formacion-academica/facultades
insert into public.faculties values
    ('administracion', 'Ciencias Administrativas', 1),
    ('biologia', 'Ciencias Biológicas', 2),
    ('contabilidad', 'Ciencias Contables', 3),
    ('economia', 'Ciencias Económicas', 4),
    ('fisica', 'Ciencias Físicas', 5),
    ('matematica', 'Ciencias Matemáticas', 6),
    ('sociales', 'Ciencias Sociales', 7),
    ('derecho', 'Derecho y Ciencia Política', 8),
    ('educacion', 'Educación', 9),
    ('farmacia', 'Farmacia y Bioquímica', 10),
    ('geologia', 'Ingeniería Geológica, Minera, Metalúrgica y Geográfica', 11),
    ('industrial', 'Ingeniería Industrial', 12),
    ('sistemas', 'Ingeniería de Sistemas e Informática', 13),
    ('electronica', 'Ingeniería Electrónica y Eléctrica', 14),
    ('letras', 'Letras y Ciencias Humanas', 15),
    ('medicina', 'Medicina', 16),
    ('veterinaria', 'Medicina Veterinaria', 17),
    ('odontologia', 'Odontología', 18),
    ('psicologia', 'Psicología', 19),
    ('quimica', 'Química e Ingeniería Química', 20),
    ('none', 'Sin facultad asociada', 21);

create table public.profiles (
    account_id uuid primary key references public.accounts (id),
    first_name text not null check (char_length(first_name) between 1 and 100 and first_name ~ '[^[:space:][:cntrl:]]' and first_name !~ '[[:cntrl:]]'),
    last_name text not null check (char_length(last_name) between 1 and 100 and last_name ~ '[^[:space:][:cntrl:]]' and last_name !~ '[[:cntrl:]]'),
    faculty_id text not null references public.faculties (id),
    created_at timestamptz not null default statement_timestamp()
);

-- Fuente de versiones y contenido. La migración no instala documentos provisionales.
create table registration_private.legal_documents (
    kind text not null check (kind in ('terms', 'privacy')),
    version text not null,
    body text not null,
    is_current boolean not null default false,
    primary key (kind, version)
);
create unique index current_legal_document on registration_private.legal_documents (kind) where is_current;

create table public.legal_acceptances (
    account_id uuid not null references public.accounts (id),
    kind text not null,
    version text not null,
    acknowledged_at timestamptz not null default statement_timestamp(),
    primary key (account_id, kind, version),
    foreign key (kind, version) references registration_private.legal_documents (kind, version)
);

alter table public.faculties enable row level security;
alter table public.profiles enable row level security;
alter table public.legal_acceptances enable row level security;
alter table registration_private.legal_documents enable row level security;
revoke all on public.faculties, public.profiles, public.legal_acceptances from public, anon, authenticated, service_role;
grant select on public.faculties to authenticated;
create policy faculties_select on public.faculties for select to authenticated using (true);

create function registration_private.live_session(p_user uuid, p_session uuid)
returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp
as $$
    select exists (select from auth.sessions s where s.id = p_session and s.user_id = p_user
        and (s.not_after is null or s.not_after > statement_timestamp()))
$$;

create function public.registration_access()
returns table (session_live boolean, institutional_current boolean)
language sql stable security definer set search_path = pg_catalog, pg_temp
as $$
    select registration_private.live_session(auth.uid(), (auth.jwt()->>'session_id')::uuid),
        coalesce((select a.institutional_verified_at <= statement_timestamp()
            and a.institutional_verified_at > statement_timestamp() - interval '2160 hours'
            from public.accounts a where a.auth_user_id = auth.uid()
                and a.institutional_verified_email = auth.jwt()->>'email'), false)
$$;

-- El rol de conexión local se provisiona fuera de Git, sin acceso a tablas.
do $$
begin
    if not exists (select from pg_catalog.pg_roles where rolname = 'mc_institutional_writer') then
        create role mc_institutional_writer nologin noinherit;
    end if;
    if exists (select from pg_catalog.pg_roles where rolname = 'mc_institutional_writer'
        and (rolsuper or rolcreaterole or rolcreatedb or rolreplication or rolbypassrls or rolinherit))
        or exists (select from pg_catalog.pg_auth_members m join pg_catalog.pg_roles r on r.oid = m.member
            where r.rolname = 'mc_institutional_writer') then
        raise exception 'El rol mc_institutional_writer tiene privilegios incompatibles';
    end if;
end;
$$;
create function registration_private.record_otp(p_user uuid, p_session uuid, p_email text)
returns boolean language plpgsql security definer set search_path = pg_catalog, pg_temp
as $$
declare event_at timestamptz;
begin
    select m.created_at into event_at from auth.mfa_amr_claims m
        join auth.sessions s on s.id = m.session_id
        join auth.users u on u.id = s.user_id
        where s.id = p_session and u.id = p_user and u.email = p_email
            and u.email ~ '^[^@[:space:]]+@unmsm[.]edu[.]pe$' and u.email_confirmed_at is not null
            and not u.is_anonymous and m.authentication_method = 'otp'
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
revoke execute on function registration_private.record_otp(uuid, uuid, text) from public, anon, authenticated, service_role;
grant usage on schema registration_private to mc_institutional_writer;
grant execute on function registration_private.record_otp(uuid, uuid, text) to mc_institutional_writer;

create function public.registration_documents()
returns table (kind text, version text, body text)
language sql stable security definer set search_path = pg_catalog, pg_temp
as $$
    select d.kind, d.version, d.body from registration_private.legal_documents d
    where d.is_current and registration_private.live_session(auth.uid(), (auth.jwt()->>'session_id')::uuid)
$$;

create function public.complete_registration(
    p_first_name text, p_last_name text, p_birth_date date, p_faculty_id text,
    p_terms_version text, p_privacy_version text
) returns text language plpgsql security definer set search_path = pg_catalog, pg_temp
as $$
declare
    account public.accounts%rowtype;
    docs integer;
begin
    -- En el alta directa solo se admite la identidad y sesión firmadas por Auth.
    if not registration_private.live_session(auth.uid(), (auth.jwt()->>'session_id')::uuid)
        or not exists (select from auth.users u where u.id = auth.uid()
            and u.email = auth.jwt()->>'email' and u.email ~ '^[^@[:space:]]+@unmsm[.]edu[.]pe$'
            and u.email_confirmed_at is not null and not u.is_anonymous)
        or (select count(*) from auth.mfa_amr_claims m where m.session_id = (auth.jwt()->>'session_id')::uuid) <> 1
        or not exists (select from auth.mfa_amr_claims m
            where m.session_id = (auth.jwt()->>'session_id')::uuid and (m.authentication_method = 'otp'
                or (m.authentication_method = 'oauth' and exists (select from auth.identities i
                    where i.user_id = auth.uid() and i.provider = 'google'
                        and i.identity_data->>'email' = auth.jwt()->>'email'
                        and i.identity_data->'email_verified' = 'true'::jsonb
                        and i.identity_data#>>'{custom_claims,hd}' = 'unmsm.edu.pe')))) then
        return 'denied';
    end if;

    select * into account from public.accounts a where a.auth_user_id = auth.uid() for update;
    if not found or account.participation_status = 'suspended' or account.deactivated_at is not null
        or account.institutional_verified_at is null or account.institutional_verified_at > statement_timestamp()
        or account.institutional_verified_email is distinct from auth.jwt()->>'email'
        or account.institutional_verified_at <= statement_timestamp() - interval '2160 hours' then
        return 'denied';
    end if;
    if account.onboarding_completed_at is not null then
        return 'completed';
    end if;
    if p_birth_date is null or not isfinite(p_birth_date) or p_birth_date > (statement_timestamp() at time zone 'America/Lima')::date
        or p_first_name is null or p_last_name is null
        or char_length(btrim(p_first_name)) not between 1 and 100 or char_length(btrim(p_last_name)) not between 1 and 100
        or p_first_name !~ '[^[:space:][:cntrl:]]' or p_last_name !~ '[^[:space:][:cntrl:]]'
        or p_first_name ~ '[[:cntrl:]]' or p_last_name ~ '[[:cntrl:]]'
        or not exists (select from public.faculties where id = p_faculty_id) then
        return 'invalid';
    end if;

    -- El catálogo no admite escrituras de cliente. El bloqueo serializa cambios de versión.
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

revoke execute on function registration_private.live_session(uuid, uuid), public.registration_access(),
    public.registration_documents(), public.complete_registration(text, text, date, text, text, text)
    from public, anon, authenticated, service_role;
grant execute on function public.registration_access(), public.registration_documents(),
    public.complete_registration(text, text, date, text, text, text) to authenticated;
