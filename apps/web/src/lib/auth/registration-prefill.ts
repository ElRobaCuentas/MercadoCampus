import 'server-only'

import { cookies } from 'next/headers'
import { getAppOrigin } from './flow'

type Prefill = { sessionId: string; firstName: string; lastName: string }
const cookieName = 'mc-registration-prefill'

export function registrationName(value: unknown): string {
  if (typeof value !== 'string') return ''
  const name = value.trim()
  return name.length <= 100 && !/[\u0000-\u001f\u007f]/.test(name) ? name : ''
}

export async function writeRegistrationPrefill(prefill: Prefill | null) {
  (await cookies()).set(cookieName, prefill ? JSON.stringify(prefill) : '', {
    httpOnly: true,
    secure: getAppOrigin().startsWith('https:'),
    sameSite: 'lax',
    path: '/registro',
    maxAge: prefill ? 15 * 60 : 0,
  })
}

export async function readRegistrationPrefill(sessionId: string | undefined) {
  if (!sessionId) return { firstName: '', lastName: '' }
  try {
    const value: unknown = JSON.parse((await cookies()).get(cookieName)?.value ?? 'null')
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('invalid')
    const data = value as Record<string, unknown>
    if (data.sessionId !== sessionId) throw new Error('session mismatch')
    return { firstName: registrationName(data.firstName), lastName: registrationName(data.lastName) }
  } catch {
    return { firstName: '', lastName: '' }
  }
}
