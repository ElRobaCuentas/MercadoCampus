import { createServerClient, type CookieOptions } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { validateSupabaseEnv } from '@/lib/supabase/env'

export async function proxy(request: NextRequest) {
  const pendingCookies = new Map<string, { value: string; options: CookieOptions }>()
  const responseHeaders = new Headers()

  try {
    const { url, key } = validateSupabaseEnv(
      process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    )
    const supabase = createServerClient(url.href, key, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(cookies, headers) {
          for (const { name, value, options } of cookies) {
            request.cookies.set(name, value)
            pendingCookies.set(name, { value, options })
          }
          for (const [name, value] of Object.entries(headers)) {
            responseHeaders.set(name, value)
          }
        },
      },
    })
    await supabase.auth.getClaims()
  } catch {
    // Las rutas públicas siguen disponibles; cada guarda verifica el acceso por separado.
  }

  const response = pendingCookies.size
    ? NextResponse.next({ request: { headers: request.headers } })
    : NextResponse.next()

  for (const [name, { value, options }] of pendingCookies) {
    response.cookies.set(name, value, options)
  }
  responseHeaders.forEach((value, name) => response.headers.set(name, value))
  response.headers.set('Cache-Control', 'private, no-store')
  return response
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico$|robots.txt$|sitemap.xml$).*)'],
}
