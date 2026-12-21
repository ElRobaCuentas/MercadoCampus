import 'server-only'

import type { Session, SupabaseClient } from '@supabase/supabase-js'
import postgres from 'postgres'
import { googleUserInfoEndpoint, validateGoogleIdentity } from './google-institutional'
import { normalizeInstitutionalEmail } from './institutional-email'
import { registrationName } from './registration-prefill'

let writer: ReturnType<typeof postgres> | undefined

function writerClient() {
  const configured = process.env.MC_INSTITUTIONAL_WRITER_URL
  if (!configured) return null
  const url = new URL(configured)
  // Build de G1-05: únicamente el rol acotado en PostgreSQL local.
  if (url.protocol !== 'postgresql:' || url.hostname !== '127.0.0.1' || url.username !== 'mc_institutional_writer') return null
  writer ??= postgres(url.href, { max: 1, idle_timeout: 10, connect_timeout: 3, prepare: false })
  return writer
}

export async function recordOtpLogin(auth: SupabaseClient['auth'], session: Session, expectedEmail: string) {
  const { data, error } = await auth.getClaims(session.access_token)
  if (error) throw error
  const claims = data?.claims
  const email = normalizeInstitutionalEmail(claims?.email)
  const methods = claims?.amr
  const method = methods?.[0]
  if (!claims || !email || email !== normalizeInstitutionalEmail(expectedEmail) || claims.sub !== session.user.id ||
      typeof claims.session_id !== 'string' || methods?.length !== 1 || typeof method !== 'object' || method.method !== 'otp') return false

  const sql = writerClient()
  if (!sql) return false
  const [result] = await sql<{ recorded: boolean }[]>`
    select registration_private.record_otp(${claims.sub}::uuid, ${claims.session_id}::uuid, ${email}) as recorded
  `
  return result?.recorded === true
}

export async function recordGoogleLogin(
  auth: SupabaseClient['auth'], session: Session, expectedEmail: string, providerToken: string,
) {
  if (!providerToken) return false
  const { data, error } = await auth.getClaims(session.access_token)
  if (error) throw error
  const claims = data?.claims
  const email = normalizeInstitutionalEmail(claims?.email)
  const methods = claims?.amr
  const method = methods?.[0]
  if (!claims || !email || email !== normalizeInstitutionalEmail(expectedEmail) || claims.sub !== session.user.id ||
      typeof claims.session_id !== 'string' || methods?.length !== 1 || typeof method !== 'object' || method.method !== 'oauth') return false

  const response = await fetch(googleUserInfoEndpoint, {
    headers: { Authorization: `Bearer ${providerToken}`, Accept: 'application/json' },
    cache: 'no-store',
    signal: AbortSignal.timeout(5000),
  })
  if (!response.ok) return false
  const userInfo: unknown = await response.json()
  const identity = validateGoogleIdentity(userInfo, email)
  if (!identity) return false

  const sql = writerClient()
  if (!sql) return false
  const [result] = await sql<{ recorded: boolean }[]>`
    select registration_private.record_oauth(${claims.sub}::uuid, ${claims.session_id}::uuid, ${identity.email}, ${identity.providerId}) as recorded
  `
  if (result?.recorded !== true || !userInfo || typeof userInfo !== 'object' || Array.isArray(userInfo)) return false
  const info = userInfo as Record<string, unknown>
  return { sessionId: claims.session_id, firstName: registrationName(info.given_name), lastName: registrationName(info.family_name) }
}
