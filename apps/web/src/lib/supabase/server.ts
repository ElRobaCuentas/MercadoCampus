import { stripProviderTokens } from '@/lib/auth/provider-token'
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { validateSupabaseEnv } from './env'

type ServerClientOptions = {
  onPkceProviderToken?: (token: string) => void
  deferCookieWrite?: (write: () => void) => void
}

export async function createClient(options: ServerClientOptions = {}) {
  const { url, key } = validateSupabaseEnv(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  )
  const cookieStore = await cookies()

  return createServerClient(
    url.href,
    key,
    {
      global: {
        fetch: async (input, init) => {
          const response = await fetch(input, { ...init, cache: 'no-store' })
          if (!options.onPkceProviderToken) return response
          const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
          return url.endsWith('/token?grant_type=pkce')
            ? stripProviderTokens(response, options.onPkceProviderToken)
            : response
        },
      },
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll(cookiesToSet) {
          try {
            const write = () => cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options))
            if (options.deferCookieWrite) options.deferCookieWrite(write)
            else write()
          } catch {
            // El proxy renueva y propaga las cookies antes de renderizar Server Components.
          }
        },
      },
    }
  )
}
