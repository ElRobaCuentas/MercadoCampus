// @vitest-environment node

import { NextRequest } from 'next/server'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createServerClient } from '@supabase/ssr'
import { proxy } from '@/proxy'

vi.mock('@supabase/ssr', () => ({ createServerClient: vi.fn() }))

beforeEach(() => {
  vi.resetAllMocks()
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://127.0.0.1:54321')
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_fixture')
})
afterEach(() => vi.unstubAllEnvs())

function mockClaims(run: (cookies: {
  getAll: () => { name: string; value: string }[]
  setAll: (items: { name: string; value: string; options: { path: string; maxAge?: number; sameSite?: 'lax' } }[], headers: Record<string, string>) => void
}) => void) {
  const getClaims = vi.fn()
  vi.mocked(createServerClient).mockImplementation((_url, _key, options) => {
    if (!('getAll' in options.cookies) || !options.cookies.setAll) throw new Error('Missing cookie adapter')
    const { getAll, setAll } = options.cookies
    getClaims.mockImplementation(async () => {
      const currentCookies = await getAll()
      run({ getAll: () => currentCookies ?? [], setAll })
    })
    return { auth: { getClaims } } as unknown as ReturnType<typeof createServerClient>
  })
  return getClaims
}

it('forwards refreshed and cleared cookies to the Next request and browser without shared caching', async () => {
  const getClaims = mockClaims(({ getAll, setAll }) => {
    expect(getAll()).toContainEqual({ name: 'fixture.0', value: 'old' })
    setAll([{ name: 'fixture.0', value: 'new', options: { path: '/', sameSite: 'lax' } }], {
      'cache-control': 'private, no-store', expires: '0', pragma: 'no-cache',
    })
    setAll([{ name: 'fixture.1', value: '', options: { path: '/', maxAge: 0 } }], {})
  })
  const request = new NextRequest('http://localhost/inicio', { headers: { cookie: 'fixture.0=old; fixture.1=stale' } })

  const response = await proxy(request)

  expect(getClaims).toHaveBeenCalledOnce()
  expect(request.cookies.get('fixture.0')?.value).toBe('new')
  expect(response.headers.get('x-middleware-request-cookie')).toBe('fixture.0=new; fixture.1=')
  expect(response.cookies.get('fixture.0')).toMatchObject({ value: 'new', path: '/', sameSite: 'lax' })
  expect(response.cookies.get('fixture.1')).toMatchObject({ value: '', maxAge: 0 })
  expect(response.headers.get('Cache-Control')).toBe('private, no-store')
  expect(response.headers.get('Expires')).toBe('0')
  expect(response.headers.get('Pragma')).toBe('no-cache')
})

it('keeps public routes available if Auth throws and emits no session cookies', async () => {
  const getClaims = mockClaims(() => { throw new Error('Unavailable') })
  const response = await proxy(new NextRequest('http://localhost/'))

  expect(getClaims).toHaveBeenCalledOnce()
  expect(response.headers.get('location')).toBeNull()
  expect(response.cookies.getAll()).toEqual([])
  expect(response.headers.get('Cache-Control')).toBe('private, no-store')
})
