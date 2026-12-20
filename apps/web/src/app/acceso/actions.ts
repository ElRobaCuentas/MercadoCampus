'use server'

import type { AuthError } from '@supabase/supabase-js'
import { redirect } from 'next/navigation'
import { getAppOrigin, getPostSignInPath, readPendingEmail, writePendingEmail } from '@/lib/auth/flow'
import { institutionalDomain, normalizeInstitutionalEmail } from '@/lib/auth/institutional-email'
import { createClient } from '@/lib/supabase/server'

type OtpSendStatus = 'enviado' | 'espera' | 'envio'

function isRateLimited(error: AuthError | null) {
  return error?.status === 429
}

async function sendCode(email: string): Promise<OtpSendStatus> {
  try {
    const { error } = await (await createClient()).auth.signInWithOtp({ email, options: { shouldCreateUser: true } })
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
  const email = normalizeInstitutionalEmail(form.get('email'))
  if (!email) redirect('/acceso?estado=dominio')
  const status = await sendCode(email)
  if (status !== 'enviado') redirect(`/acceso?estado=${status}`)
  await writePendingEmail(email)
  redirect('/acceso/verificar')
}

export async function resendCode() {
  const email = await readPendingEmail()
  if (!email) redirect('/acceso')
  const status = await sendCode(email)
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
    const { data, error } = await (await createClient()).auth.verifyOtp({ email, token, type: 'email' })
    failure = !error && data.session ? null
      : isRateLimited(error) ? 'espera'
      : error?.code === 'otp_expired' ? 'codigo'
      : 'indisponible'
  } catch {
    failure = 'indisponible'
  }
  if (failure) redirect(`/acceso/verificar?estado=${failure}`)
  await writePendingEmail(null)
  redirect(await getPostSignInPath('/acceso/verificar'))
}

export async function changeEmail() {
  await writePendingEmail(null)
  redirect('/acceso')
}
