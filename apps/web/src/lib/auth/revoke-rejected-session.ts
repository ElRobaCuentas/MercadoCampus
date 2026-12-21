import 'server-only'

import { validateSupabaseEnv } from '@/lib/supabase/env'

// Revoca solo la sesión identificada por el token recién emitido, sin usar la cookie anterior.
export async function revokeRejectedSession(accessToken: string) {
  const { url, key } = validateSupabaseEnv(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  )
  const response = await fetch(new URL('/auth/v1/logout?scope=local', url), {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${accessToken}` },
    cache: 'no-store',
    signal: AbortSignal.timeout(5000),
  })
  if (!response.ok) throw new Error('No se pudo revocar la sesión rechazada')
}
