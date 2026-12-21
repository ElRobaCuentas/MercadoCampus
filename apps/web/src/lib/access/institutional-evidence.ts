import 'server-only'

import type { SupabaseClient, User } from '@supabase/supabase-js'
import { institutionalDomain, normalizeInstitutionalEmail } from '@/lib/auth/institutional-email'

export async function readInstitutionalEvidence(auth: SupabaseClient['auth'], user: User) {
  const email = user.email
  const normalized = normalizeInstitutionalEmail(email)
  if (!email || !normalized || !user.email_confirmed_at) return null

  const { data, error } = await auth.getClaims()
  if (error) throw error
  const claims = data?.claims
  if (!claims || claims.sub !== user.id || normalizeInstitutionalEmail(claims.email) !== normalized || !claims.session_id) return null

  // La lista de identidades vinculadas no identifica el método de esta sesión.
  const [entry, ...otherMethods] = Array.isArray(claims.amr) ? claims.amr : []
  if (otherMethods.length || !entry || typeof entry !== 'object') return null
  if (entry.method === 'otp') return { userId: user.id, email }
  if (entry.method !== 'oauth') return null

  // Google es el único proveedor OAuth habilitado para el producto.
  const [google, ...otherIdentities] = user.identities?.filter(({ provider }) => provider === 'google') ?? []
  const identity = google?.identity_data
  if (!otherIdentities.length && google?.user_id === user.id && normalizeInstitutionalEmail(identity?.email) === normalized &&
      identity?.email_verified === true && identity.custom_claims?.hd === institutionalDomain) {
    return { userId: user.id, email }
  }
  return null
}
