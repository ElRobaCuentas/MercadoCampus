import { getAppOrigin, getPostSignInPath, writePendingEmail } from '@/lib/auth/flow'
import { createClient } from '@/lib/supabase/server'

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  const code = params.get('code')
  let destination = '/acceso?estado=google'

  if (params.get('error') === 'access_denied') {
    destination = '/acceso?estado=google-no-completado'
  } else if (code && !params.has('error') && !params.has('error_code')) {
    try {
      const { data, error } = await (await createClient()).auth.exchangeCodeForSession(code)
      if (!error && data.session) {
        await writePendingEmail(null)
        destination = await getPostSignInPath('/auth/callback')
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
