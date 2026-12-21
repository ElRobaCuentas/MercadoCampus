'use server'

import { isAuthSessionMissingError, type AuthError } from '@supabase/supabase-js'
import { redirect } from 'next/navigation'
import { getAppOrigin, getPostSignInPath, readPendingEmail, writePendingEmail } from '@/lib/auth/flow'
import { institutionalDomain, normalizeInstitutionalEmail } from '@/lib/auth/institutional-email'
import { createClient } from '@/lib/supabase/server'
import { recordOtpLogin } from '@/lib/auth/record-institutional-login'
import { writeRegistrationPrefill } from '@/lib/auth/registration-prefill'
import { revokeRejectedSession } from '@/lib/auth/revoke-rejected-session'

type OtpSendStatus = 'enviado' | 'espera' | 'envio'

function isRateLimited(error: AuthError | null) {
  return error?.status === 429
}

async function sendCode(email: string, shouldCreateUser: boolean): Promise<OtpSendStatus> {
  try {
    const { error } = await (await createClient()).auth.signInWithOtp({ email, options: { shouldCreateUser } })
    return error ? isRateLimited(error) ? 'espera' : 'envio' : 'enviado'
  } catch {
    return 'envio'
  }
}

export async function startGoogle() {
  let destination = '/acceso?estado=google'
  try {
    const { data, error } = await (await createClient()).auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: new URL('/auth/callback', getAppOrigin()).href,
        scopes: 'openid',
        queryParams: { hd: institutionalDomain, prompt: 'select_account' },
        skipBrowserRedirect: true,
      },
    })
    if (!error && data.url) destination = data.url
  } catch {
    // La interfaz ofrece reintentar o continuar con correo.
  }
  redirect(destination)
}

export async function requestCode(form: FormData) {
  const { data } = await (await createClient()).auth.getUser()
  const email = normalizeInstitutionalEmail(data.user ? data.user.email : form.get('email'))
  if (!email) redirect('/acceso?estado=dominio')
  const status = await sendCode(email, !data.user)
  if (status !== 'enviado') redirect(`/acceso?estado=${status}`)
  await writePendingEmail(email)
  redirect('/acceso/verificar')
}

export async function resendCode() {
  const email = await readPendingEmail()
  if (!email) redirect('/acceso')
  const { data } = await (await createClient()).auth.getUser()
  if (data.user && normalizeInstitutionalEmail(data.user.email) !== email) redirect('/acceso')
  const status = await sendCode(email, !data.user)
  if (status === 'enviado') await writePendingEmail(email)
  redirect(`/acceso/verificar?estado=${status}`)
}

export async function verifyCode(form: FormData) {
  const email = await readPendingEmail()
  if (!email) redirect('/acceso')
  const token = form.get('code')
  if (typeof token !== 'string' || !/^\d{6}$/.test(token)) redirect('/acceso/verificar?estado=codigo')

  let failure: string | null
  try {
    const deferredCookies: Array<() => void> = []
    const { auth } = await createClient({ deferCookieWrite: (write) => { deferredCookies.push(write) } })
    const { data: before, error: beforeError } = await auth.getUser()
    if ((beforeError && !isAuthSessionMissingError(beforeError)) || (before.user && normalizeInstitutionalEmail(before.user.email) !== email)) {
      failure = 'indisponible'
    } else {
      const { data, error } = await auth.verifyOtp({ email, token, type: 'email' })
      if (!error && data.session) {
        if (before.user && before.user.id !== data.session.user.id) {
          await revokeRejectedSession(data.session.access_token)
          failure = 'indisponible'
        } else {
          // La sesión válida se conserva aunque falle el registro de vigencia.
          deferredCookies.forEach((write) => write())
          failure = await recordOtpLogin(auth, data.session, email) ? null : 'indisponible'
        }
      } else {
        failure = isRateLimited(error) ? 'espera' : error?.code === 'otp_expired' ? 'codigo' : 'indisponible'
      }
    }
  } catch {
    failure = 'indisponible'
  }
  if (failure) redirect(`/acceso/verificar?estado=${failure}`)
  await writeRegistrationPrefill(null)
  await writePendingEmail(null)
  redirect(await getPostSignInPath('/acceso/verificar'))
}

export async function changeEmail() {
  await writePendingEmail(null)
  redirect('/acceso')
}

export async function signOut() {
  let failed = false
  try {
    const { error } = await (await createClient()).auth.signOut({ scope: 'local' })
    failed = Boolean(error)
    await writePendingEmail(null)
    await writeRegistrationPrefill(null)
  } catch {
    failed = true
  }
  redirect(failed ? '/acceso?estado=salida' : '/acceso')
}
