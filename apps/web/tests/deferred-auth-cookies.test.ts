import { beforeEach, expect, it, vi } from 'vitest'

const { cookieSet, createServerClient } = vi.hoisted(() => ({ cookieSet: vi.fn(), createServerClient: vi.fn() }))
vi.mock('next/headers', () => ({ cookies: async () => ({ getAll: () => [], set: cookieSet }) }))
vi.mock('@supabase/ssr', () => ({ createServerClient }))
vi.mock('@/lib/supabase/env', () => ({ validateSupabaseEnv: () => ({ url: new URL('http://127.0.0.1:54321'), key: 'public' }) }))

import { createClient } from '@/lib/supabase/server'

beforeEach(() => vi.clearAllMocks())

it('defers SSR cookie writes until the callback accepts the identity', async () => {
  const deferred: Array<() => void> = []
  await createClient({ deferCookieWrite: (write) => deferred.push(write) })
  const options = createServerClient.mock.calls[0][2]
  options.cookies.setAll([{ name: 'auth', value: 'test-session', options: { httpOnly: true } }])
  expect(cookieSet).not.toHaveBeenCalled()
  deferred.forEach((write) => write())
  expect(cookieSet).toHaveBeenCalledWith('auth', 'test-session', { httpOnly: true })
})
