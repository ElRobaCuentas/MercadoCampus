import type { AccessView } from './contract'

type AccountState = {
  participation_status: 'active' | 'restricted' | 'suspended'
  onboarding_completed_at: string | null
  deactivated_at: string | null
}

export type AccessOperation = 'marketplace' | 'create_or_publish_offer' | 'suspension_notice'

export type AccessResolution =
  | { ok: true; access: AccessView; account: 'unchecked' | 'missing' | 'present' }
  | { ok: false; reason: 'identity_unavailable' | 'account_unavailable' | 'evidence_unavailable' }

export function parseAccountState(value: unknown): AccountState | null {
  if (typeof value !== 'object' || value === null) return null
  const { participation_status, onboarding_completed_at, deactivated_at } = value as Record<string, unknown>
  const isTimestamp = (field: unknown): field is string | null =>
    field === null || (typeof field === 'string' && Number.isFinite(Date.parse(field)))

  if (
    (participation_status !== 'active' && participation_status !== 'restricted' && participation_status !== 'suspended') ||
    !isTimestamp(onboarding_completed_at) || !isTimestamp(deactivated_at)
  ) return null

  return { participation_status, onboarding_completed_at, deactivated_at }
}

export function classifyAccount(account: AccountState | null, eligibility: 'confirmed' | 'unavailable' | 'expired'): AccessView {
  if (account?.participation_status === 'suspended') return { kind: 'suspended', entry: '/cuenta/suspendida' }
  if (eligibility === 'expired') return { kind: 'institutional_reverification_required', entry: '/acceso' }
  if (eligibility !== 'confirmed') return { kind: 'institutional_access_unavailable', entry: null }
  if (account?.deactivated_at) return { kind: 'deactivated', entry: '/cuenta/reactivar' }
  if (!account?.onboarding_completed_at) return { kind: 'registration_required', entry: '/registro' }

  return {
    kind: 'marketplace',
    entry: '/inicio',
    canCreateOrPublishNewOffer: account.participation_status === 'active',
  }
}

export function decideOperation(resolution: AccessResolution, operation: AccessOperation) {
  if (!resolution.ok) return { ok: false, status: 503, access: null } as const
  const { access } = resolution
  if (access.kind === 'anonymous') return { ok: false, status: 401, access } as const

  const allowed =
    (operation === 'suspension_notice' && access.kind === 'suspended') ||
    (operation === 'marketplace' && access.kind === 'marketplace') ||
    (operation === 'create_or_publish_offer' && access.kind === 'marketplace' && access.canCreateOrPublishNewOffer)

  return allowed ? { ok: true, access } as const : { ok: false, status: 403, access } as const
}

type Entry = Exclude<AccessView['entry'], null>

// Solo se agregan destinos aquí una vez que la ruta correspondiente existe.
const availableEntries: readonly Entry[] = ['/acceso', '/cuenta/suspendida', '/registro']

export function getAccessRedirect(
  access: AccessView,
  currentPath: string,
  deployedEntries: readonly Entry[] = availableEntries,
): Entry | null {
  if (!access.entry || !deployedEntries.includes(access.entry) || access.entry === currentPath) return null
  return access.entry
}

export function getSafeReturnPath(
  requested: unknown,
  access: AccessView,
  currentPath: string,
  deployedEntries: readonly Entry[] = availableEntries,
): Entry | null {
  // El único destino privado previsto para el retorno de G1 es /inicio.
  if (access.kind !== 'marketplace' || requested !== '/inicio') return null
  return getAccessRedirect(access, currentPath, deployedEntries)
}
