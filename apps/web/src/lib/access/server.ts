import 'server-only'

import { isAuthSessionMissingError, type AuthError, type User } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import type { AccessViewResult } from './contract'
import { readInstitutionalEvidence } from './institutional-evidence'
import { classifyAccount, decideOperation, parseAccountState, type AccessOperation, type AccessResolution } from './policy'

const accountColumns = 'onboarding_completed_at,participation_status,deactivated_at'

// Solo código de servidor puede aportar una constancia obtenida de una fuente confiable.
type ReadInstitutionalEvidence = (userId: string) => Promise<{ userId: string; email: string } | null>

function isInvalidSession(error: AuthError) {
  return isAuthSessionMissingError(error) || [
    'bad_jwt', 'no_authorization', 'session_not_found', 'session_expired',
    'refresh_token_not_found', 'refresh_token_already_used', 'user_not_found',
  ].includes(error.code ?? '')
}

export async function resolveAccess(readEvidence?: ReadInstitutionalEvidence): Promise<AccessResolution> {
  let supabase: Awaited<ReturnType<typeof createClient>>
  let user: User
  try {
    supabase = await createClient()
    const { data, error } = await supabase.auth.getUser()
    if (error && !isInvalidSession(error)) return { ok: false, reason: 'identity_unavailable' }
    if (error || !data.user || data.user.is_anonymous) {
      return { ok: true, access: { kind: 'anonymous', entry: '/acceso' }, account: 'unchecked' }
    }
    user = data.user
  } catch {
    return { ok: false, reason: 'identity_unavailable' }
  }

  let account: ReturnType<typeof parseAccountState>
  let institutionalCurrent = true
  try {
    // El lector inyectado es exclusivo del arnés existente de G1-01.
    if (!readEvidence) {
      const { data, error } = await supabase.rpc('registration_access').single<{ session_live: boolean; institutional_current: boolean }>()
      if (error || typeof data?.session_live !== 'boolean' || typeof data.institutional_current !== 'boolean') {
        return { ok: false, reason: 'account_unavailable' }
      }
      if (!data.session_live) return { ok: true, access: { kind: 'anonymous', entry: '/acceso' }, account: 'unchecked' }
      institutionalCurrent = data.institutional_current
    }
    const { data, error } = await supabase.from('accounts').select(accountColumns).maybeSingle()
    if (error) return { ok: false, reason: 'account_unavailable' }
    account = parseAccountState(data)
    if (data !== null && account === null) return { ok: false, reason: 'account_unavailable' }
  } catch {
    return { ok: false, reason: 'account_unavailable' }
  }

  let eligibility: 'confirmed' | 'unavailable' | 'expired' = 'unavailable'
  if (account?.participation_status !== 'suspended' && user.email) {
    try {
      const evidence = readEvidence
        ? await readEvidence(user.id)
        : await readInstitutionalEvidence(supabase.auth, user)
      if (evidence?.userId === user.id && evidence.email === user.email) eligibility = institutionalCurrent ? 'confirmed' : 'expired'
    } catch {
      return { ok: false, reason: 'evidence_unavailable' }
    }
  }

  return { ok: true, access: classifyAccount(account, eligibility), account: account ? 'present' : 'missing' }
}

export async function getAccessView(readEvidence?: ReadInstitutionalEvidence): Promise<AccessViewResult> {
  const result = await resolveAccess(readEvidence)
  return result.ok ? { ok: true, access: result.access } : { ok: false }
}

export async function authorizeAccess(operation: AccessOperation, readEvidence?: ReadInstitutionalEvidence) {
  return decideOperation(await resolveAccess(readEvidence), operation)
}
