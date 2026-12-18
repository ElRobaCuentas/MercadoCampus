export function validateSupabaseEnv(rawUrl: string | undefined, key: string | undefined) {
  const url = rawUrl ? URL.parse(rawUrl) : null

  if (!url || !['http:', 'https:'].includes(url.protocol) ||
      url.username || url.password || url.search || url.hash) {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL debe ser una URL HTTP(S) sin credenciales, consulta ni fragmento.')
  }

  if (!key || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) {
    throw new Error('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY debe contener una clave publicable de Supabase.')
  }

  return { url, key }
}
