import { beforeEach, describe, expect, it, vi } from 'vitest'

const { get, set } = vi.hoisted(() => ({ get: vi.fn(), set: vi.fn() }))
vi.mock('server-only', () => ({}))
vi.mock('next/headers', () => ({ cookies: async () => ({ get, set }) }))
vi.mock('@/lib/auth/flow', () => ({ getAppOrigin: () => 'http://127.0.0.1:3000' }))

import { readRegistrationPrefill, registrationName, writeRegistrationPrefill } from '@/lib/auth/registration-prefill'

describe('registration prefill', () => {
  beforeEach(() => vi.clearAllMocks())

  it('writes short-lived server-only fields and reads them only for the same session', async () => {
    const prefill = { sessionId: 'session-a', firstName: 'Ana María', lastName: 'Pérez López' }
    await writeRegistrationPrefill(prefill)
    expect(set).toHaveBeenCalledWith('mc-registration-prefill', JSON.stringify(prefill), expect.objectContaining({
      httpOnly: true, sameSite: 'lax', path: '/registro', maxAge: 900,
    }))
    get.mockReturnValue({ value: JSON.stringify(prefill) })
    expect(await readRegistrationPrefill('session-a')).toEqual({ firstName: 'Ana María', lastName: 'Pérez López' })
    expect(await readRegistrationPrefill('session-b')).toEqual({ firstName: '', lastName: '' })
    expect(await readRegistrationPrefill(undefined)).toEqual({ firstName: '', lastName: '' })
  })

  it('clears the cookie and ignores invalid or missing fields independently', async () => {
    await writeRegistrationPrefill(null)
    expect(set).toHaveBeenCalledWith('mc-registration-prefill', '', expect.objectContaining({ maxAge: 0, path: '/registro' }))
    get.mockReturnValue({ value: JSON.stringify({ sessionId: 's', firstName: 'Ana', lastName: null }) })
    expect(await readRegistrationPrefill('s')).toEqual({ firstName: 'Ana', lastName: '' })
    get.mockReturnValue({ value: '{' })
    expect(await readRegistrationPrefill('s')).toEqual({ firstName: '', lastName: '' })
    expect(registrationName('a'.repeat(101))).toBe('')
    expect(registrationName('Ana\nMaría')).toBe('')
  })
})
