import { beforeEach, describe, expect, it, vi } from 'vitest'

const { createClient, exchangeCodeForSession, getUser, writeCookies, writePendingEmail, getPostSignInPath, recordGoogleLogin, writeRegistrationPrefill, revokeRejectedSession } = vi.hoisted(() => ({
  createClient: vi.fn(),
  exchangeCodeForSession: vi.fn(),
  getUser: vi.fn(),
  writeCookies: vi.fn(),
  writePendingEmail: vi.fn(),
  getPostSignInPath: vi.fn(),
  recordGoogleLogin: vi.fn(),
  writeRegistrationPrefill: vi.fn(),
  revokeRejectedSession: vi.fn(),
}))

vi.mock('@/lib/supabase/server', () => ({ createClient }))
vi.mock('@/lib/auth/flow', () => ({
  getAppOrigin: () => 'http://127.0.0.1:3000',
  getPostSignInPath,
  writePendingEmail,
}))
vi.mock('@/lib/auth/record-institutional-login', () => ({ recordOtpLogin: vi.fn(), recordGoogleLogin }))
vi.mock('@/lib/auth/registration-prefill', () => ({ writeRegistrationPrefill }))
vi.mock('@/lib/auth/revoke-rejected-session', () => ({ revokeRejectedSession }))

import { GET } from '@/app/auth/callback/route'

const session = {
  access_token: 'session-token',
  refresh_token: 'refresh-token',
  expires_in: 3600,
  token_type: 'bearer',
  user: { id: 'user-one', email: 'Juan.MatiasL@unmsm.edu.pe' },
}

beforeEach(() => {
  vi.clearAllMocks()
  writePendingEmail.mockResolvedValue(undefined)
  getPostSignInPath.mockResolvedValue('/registro')
  exchangeCodeForSession.mockResolvedValue({ data: { session }, error: null })
  getUser.mockResolvedValue({ data: { user: null }, error: null })
  recordGoogleLogin.mockResolvedValue({ sessionId: 'session-one', firstName: 'Ana', lastName: 'Pérez' })
  createClient.mockImplementation(async (options?: { onPkceProviderToken?: (token: string) => void; deferCookieWrite?: (write: () => void) => void }) => {
    options?.onPkceProviderToken?.('google-access-token')
    options?.deferCookieWrite?.(writeCookies)
    return { auth: { exchangeCodeForSession, getUser } }
  })
})

function callback() {
  return GET(new Request('http://127.0.0.1:3000/auth/callback?code=auth-code'))
}

describe('GET /auth/callback', () => {
  it('records the Google exchange with the captured provider token before redirecting', async () => {
    const response = await callback()

    expect(exchangeCodeForSession).toHaveBeenCalledWith('auth-code')
    expect(writePendingEmail).toHaveBeenCalledWith(null)
    expect(recordGoogleLogin).toHaveBeenCalledTimes(1)
    expect(recordGoogleLogin.mock.calls[0][1]).toBe(session)
    expect(recordGoogleLogin.mock.calls[0][2]).toBe('juan.matiasl@unmsm.edu.pe')
    expect(recordGoogleLogin.mock.calls[0][3]).toBe('google-access-token')
    expect(response.status).toBe(303)
    expect(response.headers.get('location')).toBe('http://127.0.0.1:3000/registro#')
    expect(writeRegistrationPrefill).toHaveBeenLastCalledWith({ sessionId: 'session-one', firstName: 'Ana', lastName: 'Pérez' })
  })

  it('does not retain names for a completed account', async () => {
    getPostSignInPath.mockResolvedValue('/inicio')
    await callback()
    expect(writeRegistrationPrefill).toHaveBeenCalledTimes(1)
    expect(writeRegistrationPrefill).toHaveBeenCalledWith(null)
  })

  it('reverifies the same account and commits its new session', async () => {
    getUser.mockResolvedValue({ data: { user: { id: 'user-one' } }, error: null })
    getPostSignInPath.mockResolvedValue('/acceso')
    const response = await callback()
    expect(recordGoogleLogin).toHaveBeenCalledOnce()
    expect(writeCookies).toHaveBeenCalledOnce()
    expect(response.headers.get('location')).toBe('http://127.0.0.1:3000/acceso#')
  })

  it('rejects a different Google identity without writing its session or recording verification', async () => {
    getUser.mockResolvedValue({ data: { user: { id: 'other-user' } }, error: null })
    const response = await callback()
    expect(recordGoogleLogin).not.toHaveBeenCalled()
    expect(revokeRejectedSession).toHaveBeenCalledWith('session-token')
    expect(writeCookies).not.toHaveBeenCalled()
    expect(getPostSignInPath).not.toHaveBeenCalled()
    expect(response.headers.get('location')).toBe('http://127.0.0.1:3000/acceso?estado=cuenta-distinta#')
  })

  it('does not revoke a valid identity when institutional recording fails', async () => {
    getUser.mockResolvedValue({ data: { user: { id: 'user-one' } }, error: null })
    recordGoogleLogin.mockRejectedValue(new Error('writer unavailable'))
    await callback()
    expect(revokeRejectedSession).not.toHaveBeenCalled()
    expect(writeCookies).toHaveBeenCalledOnce()
  })

  it('does not publish rejected cookies if targeted revocation fails', async () => {
    getUser.mockResolvedValue({ data: { user: { id: 'other-user' } }, error: null })
    revokeRejectedSession.mockRejectedValueOnce(new Error('unavailable'))
    const response = await callback()
    expect(writeCookies).not.toHaveBeenCalled()
    expect(recordGoogleLogin).not.toHaveBeenCalled()
    expect(response.headers.get('location')).toBe('http://127.0.0.1:3000/acceso?estado=indisponible#')
  })

  it('does not exchange the code if the current session cannot be checked', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: new Error('unavailable') })
    const response = await callback()
    expect(exchangeCodeForSession).not.toHaveBeenCalled()
    expect(writeCookies).not.toHaveBeenCalled()
    expect(response.headers.get('location')).toBe('http://127.0.0.1:3000/acceso?estado=indisponible#')
  })

  it('keeps the sign-in flow working when recording fails', async () => {
    recordGoogleLogin.mockRejectedValue(new Error('writer unavailable'))

    const response = await callback()

    expect(recordGoogleLogin).toHaveBeenCalledTimes(1)
    expect(response.status).toBe(303)
    expect(response.headers.get('location')).toBe('http://127.0.0.1:3000/registro#')
  })

  it('skips recording when the exchange exposes no provider token', async () => {
    createClient.mockImplementation(async () => ({ auth: { exchangeCodeForSession, getUser } }))

    const response = await callback()

    expect(recordGoogleLogin).not.toHaveBeenCalled()
    expect(response.status).toBe(303)
    expect(response.headers.get('location')).toBe('http://127.0.0.1:3000/registro#')
  })
})
