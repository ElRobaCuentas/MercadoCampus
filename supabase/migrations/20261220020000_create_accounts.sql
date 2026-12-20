create table public.accounts (
    id uuid primary key default gen_random_uuid(),
    auth_user_id uuid not null unique references auth.users (id) on delete restrict,
    onboarding_completed_at timestamptz,
    participation_status text not null default 'active',
    deactivated_at timestamptz,

    constraint accounts_participation_status_check
        check (participation_status in ('active', 'restricted', 'suspended'))
);

-- El estado operativo por sí solo no habilita la cuenta.
comment on column public.accounts.onboarding_completed_at is
    'NULL indica que el registro aún no se ha completado.';
comment on column public.accounts.deactivated_at is
    'Desactivación voluntaria vigente, independiente del estado de participación.';

alter table public.accounts enable row level security;

-- La tabla no se expone a la API hasta definir los permisos de acceso.
revoke all on table public.accounts from public, anon, authenticated, service_role;
