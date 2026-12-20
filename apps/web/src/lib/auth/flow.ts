import 'server-only'

import { cookies } from 'next/headers'
import { getAccessView } from '@/lib/access/server'
import { getAccessRedirect } from '@/lib/access/policy'
import { normalizeInstitutionalEmail } from './institutional-email'

const pendingEmailCookie = 'mc-otp-email'
const localOrigin = 'http://127.0.0.1:3000'

export function getAppOrigin() {
  const configured = process.env.APP_ORIGIN?.trim() || undefined
  if (!configured && process.env.NODE_ENV === 'production') {
    throw new Error('APP_ORIGIN es obligatorio fuera del entorno local')
  }
  const url = new URL(configured ?? localOrigin)
  const isLoopback = url.protocol === 'http:' && url.hostname === '127.0.0.1'
  if ((!isLoopback && url.protocol !== 'https:') || url.href !== `${url.origin}/`) {
    throw new Error('APP_ORIGIN debe ser un origen HTTPS o el origen HTTP local')
  }
  return url.origin
}

export async function readPendingEmail() {
  return normalizeInstitutionalEmail((await cookies()).get(pendingEmailCookie)?.value)
}

export async function writePendingEmail(email: string | null) {
  (await cookies()).set(pendingEmailCookie, email ?? '', {
    httpOnly: true,
    secure: getAppOrigin().startsWith('https:'),
    sameSite: 'lax',
    path: '/acceso',
    maxAge: email ? 15 * 60 : 0,
  })
}

export async function getPostSignInPath(currentPath: string) {
  const view = await getAccessView()
  return view.ok ? getAccessRedirect(view.access, currentPath) ?? '/acceso' : '/acceso?estado=indisponible'
}
