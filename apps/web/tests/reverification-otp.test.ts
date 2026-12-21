import { beforeEach, describe, expect, it, vi } from 'vitest'

const { createClient, getUser, verifyOtp, recordOtpLogin, writeCookies, redirect, revokeRejectedSession } = vi.hoisted(() => ({
  createClient: vi.fn(), getUser: vi.fn(), verifyOtp: vi.fn(), recordOtpLogin: vi.fn(), writeCookies: vi.fn(), redirect: vi.fn(), revokeRejectedSession: vi.fn(),
}))
vi.mock('next/navigation', () => ({ redirect }))
vi.mock('@/lib/supabase/server', () => ({ createClient }))
vi.mock('@/lib/auth/record-institutional-login', () => ({ recordOtpLogin }))
vi.mock('@/lib/auth/registration-prefill', () => ({ writeRegistrationPrefill: vi.fn() }))
vi.mock('@/lib/auth/revoke-rejected-session', () => ({ revokeRejectedSession }))
vi.mock('@/lib/auth/flow', () => ({
  getAppOrigin: () => 'http://127.0.0.1:3000', getPostSignInPath: async () => '/acceso',
  readPendingEmail: async () => 'fixture@unmsm.edu.pe', writePendingEmail: vi.fn(),
}))

import { verifyCode } from '@/app/acceso/actions'

beforeEach(() => {
  vi.clearAllMocks()
  redirect.mockImplementation((path: string) => { throw new Error(`redirect:${path}`) })
  getUser.mockResolvedValue({ data: { user: { id: 'original', email: 'fixture@unmsm.edu.pe' } }, error: null })
  verifyOtp.mockResolvedValue({ data: { session: { access_token: 'new-token', user: { id: 'original' } } }, error: null })
  recordOtpLogin.mockResolvedValue(true)
  createClient.mockImplementation(async (options: { deferCookieWrite: (write: () => void) => void }) => {
    options.deferCookieWrite(writeCookies)
    return { auth: { getUser, verifyOtp } }
  })
})

function form() { const data = new FormData(); data.set('code', '123456'); return data }

describe('OTP reverification identity binding', () => {
  it('accepts the same account only after recording verification', async () => {
    await expect(verifyCode(form())).rejects.toThrow('redirect:/acceso')
    expect(recordOtpLogin).toHaveBeenCalledOnce()
    expect(writeCookies).toHaveBeenCalledOnce()
  })

  it('does not commit a different identity or record its verification', async () => {
    verifyOtp.mockResolvedValue({ data: { session: { access_token: 'rejected-token', user: { id: 'different' } } }, error: null })
    await expect(verifyCode(form())).rejects.toThrow('redirect:/acceso/verificar?estado=indisponible')
    expect(recordOtpLogin).not.toHaveBeenCalled()
    expect(writeCookies).not.toHaveBeenCalled()
    expect(revokeRejectedSession).toHaveBeenCalledWith('rejected-token')
  })

  it('retains a valid new session when the institutional writer fails', async () => {
    recordOtpLogin.mockRejectedValue(new Error('writer unavailable'))
    await expect(verifyCode(form())).rejects.toThrow('redirect:/acceso/verificar?estado=indisponible')
    expect(writeCookies).toHaveBeenCalledOnce()
    expect(revokeRejectedSession).not.toHaveBeenCalled()
  })

  it('never publishes rejected cookies if revocation is unavailable', async () => {
    verifyOtp.mockResolvedValue({ data: { session: { access_token: 'rejected-token', user: { id: 'different' } } }, error: null })
    revokeRejectedSession.mockRejectedValueOnce(new Error('unavailable'))
    await expect(verifyCode(form())).rejects.toThrow('redirect:/acceso/verificar?estado=indisponible')
    expect(writeCookies).not.toHaveBeenCalled()
    expect(recordOtpLogin).not.toHaveBeenCalled()
  })
})
