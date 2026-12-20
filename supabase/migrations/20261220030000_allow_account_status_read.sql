-- Exponer solo los campos necesarios para resolver el acceso de la cuenta propia.
grant select (onboarding_completed_at, participation_status, deactivated_at)
    on table public.accounts to authenticated;

create policy accounts_select_own
    on public.accounts
    for select
    to authenticated
    using (auth_user_id = (select auth.uid()));
