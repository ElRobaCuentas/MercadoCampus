import { institutionalDomain, normalizeInstitutionalEmail } from './institutional-email'

export const googleUserInfoEndpoint = 'https://openidconnect.googleapis.com/v1/userinfo'

export type GoogleIdentity = {
  providerId: string
  email: string
}

export function validateGoogleIdentity(payload: unknown, expectedEmail: string): GoogleIdentity | null {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null
  const info = payload as Record<string, unknown>
  if (typeof info.sub !== 'string' || info.sub.length === 0 || info.sub !== info.sub.trim()) return null
  const email = normalizeInstitutionalEmail(info.email)
  if (!email || email !== normalizeInstitutionalEmail(expectedEmail) ||
      info.email_verified !== true || info.hd !== institutionalDomain) return null
  return { providerId: info.sub, email }
}
