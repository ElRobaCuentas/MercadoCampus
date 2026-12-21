import { getAppOrigin, getPostSignInPath, writePendingEmail } from '@/lib/auth/flow'
import { normalizeInstitutionalEmail } from '@/lib/auth/institutional-email'
import { recordGoogleLogin } from '@/lib/auth/record-institutional-login'
import { createClient } from '@/lib/supabase/server'
import { writeRegistrationPrefill } from '@/lib/auth/registration-prefill'
import { isAuthSessionMissingError } from '@supabase/supabase-js'
import { revokeRejectedSession } from '@/lib/auth/revoke-rejected-session'

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  const code = params.get('code')
  let destination = '/acceso?estado=google'

  if (params.get('error') === 'access_denied') {
    destination = '/acceso?estado=google-no-completado'
  } else if (code && !params.has('error') && !params.has('error_code')) {
    try {
      const captured: { providerToken: string | null } = { providerToken: null }
      const deferredCookies: Array<() => void> = []
      const supabase = await createClient({
        onPkceProviderToken: (token) => { captured.providerToken = token },
        deferCookieWrite: (write) => { deferredCookies.push(write) },
      })
      const { data: before, error: beforeError } = await supabase.auth.getUser()
      if (beforeError && !isAuthSessionMissingError(beforeError)) throw beforeError
      const { data, error } = await supabase.auth.exchangeCodeForSession(code)
      if (!error && data.session) {
        await writePendingEmail(null)
        await writeRegistrationPrefill(null)
        if (before.user && before.user.id !== data.session.user.id) {
          // No se envían las cookies de la identidad distinta al navegador.
          await revokeRejectedSession(data.session.access_token)
          return new Response(null, {
            status: 303,
            headers: {
              Location: `${new URL('/acceso?estado=cuenta-distinta', getAppOrigin()).href}#`,
              'Cache-Control': 'private, no-store',
              'Referrer-Policy': 'no-referrer',
            },
          })
        }
        deferredCookies.forEach((write) => write())
        const email = normalizeInstitutionalEmail(data.session.user.email)
        const providerToken = captured.providerToken
        let prefill: Awaited<ReturnType<typeof recordGoogleLogin>> = false
        if (email && providerToken) {
          try {
            prefill = await recordGoogleLogin(supabase.auth, data.session, email, providerToken)
          } catch {
            // La vigencia institucional no debe impedir completar el inicio de sesión.
          }
        }
        destination = await getPostSignInPath('/auth/callback')
        if (prefill && destination === '/registro') await writeRegistrationPrefill(prefill)
      }
    } catch {
      destination = '/acceso?estado=indisponible'
    }
  }

  return new Response(null, {
    status: 303,
    headers: {
      // El fragmento vacío evita heredar detalles del error del proveedor.
      Location: `${new URL(destination, getAppOrigin()).href}#`,
      'Cache-Control': 'private, no-store',
      'Referrer-Policy': 'no-referrer',
    },
  })
}
