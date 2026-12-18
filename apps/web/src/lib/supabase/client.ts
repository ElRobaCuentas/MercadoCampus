import { createBrowserClient } from '@supabase/ssr'
import { validateSupabaseEnv } from './env'

export function createClient() {
  const { url, key } = validateSupabaseEnv(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  )

  return createBrowserClient(url.href, key)
}
