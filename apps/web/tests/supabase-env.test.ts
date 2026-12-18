import { describe, expect, it } from 'vitest'
import { validateSupabaseEnv } from '@/lib/supabase/env'

const localUrl = 'http://127.0.0.1:54321'
const placeholderKey = 'sb_publishable_test_placeholder'

describe('Configuración de Supabase', () => {
  it('acepta una URL local con una clave publicable', () => {
    const { url } = validateSupabaseEnv(localUrl, placeholderKey)
    expect(url.origin).toBe(localUrl)
  })

  it('rechaza una URL con credenciales y no incluye su valor en el error', () => {
    expect(() => validateSupabaseEnv('http://user:placeholder@127.0.0.1:54321', placeholderKey))
      .toThrow(/^NEXT_PUBLIC_SUPABASE_URL debe ser una URL HTTP\(S\) sin credenciales, consulta ni fragmento\.$/)
  })

  it.each([undefined, 'not-a-publishable-key'])('rechaza una clave ausente o no publicable', (key) => {
    expect(() => validateSupabaseEnv(localUrl, key))
      .toThrow(/^NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY debe contener una clave publicable de Supabase\.$/)
  })
})
