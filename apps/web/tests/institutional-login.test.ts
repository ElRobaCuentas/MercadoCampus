import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Session, SupabaseClient } from '@supabase/supabase-js'

const { sql } = vi.hoisted(() => ({ sql: vi.fn() }))
vi.mock('server-only', () => ({}))
vi.mock('postgres', () => ({ default: () => sql }))
vi.mock('@/lib/auth/registration-prefill', () => ({
  registrationName: (value: unknown) => typeof value === 'string' ? value.trim() : '',
}))

import { recordGoogleLogin, recordOtpLogin } from '@/lib/auth/record-institutional-login'

const session = { access_token: 'session-token', user: { id: 'user-id' } } as Session
const email = 'test@unmsm.edu.pe'
const auth = (method: string) => ({
  getClaims: vi.fn().mockResolvedValue({ data: { claims: {
    sub: 'user-id', email, session_id: 'session-id', amr: [{ method }],
  } }, error: null }),
}) as unknown as SupabaseClient['auth']

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.clearAllMocks() })

describe('institutional login recording', () => {
  it('returns only validated Google names after successfully recording verification', async () => {
    vi.stubEnv('MC_INSTITUTIONAL_WRITER_URL', 'postgresql://mc_institutional_writer:local@127.0.0.1:54322/postgres')
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      sub: 'provider-id', email, email_verified: true, hd: 'unmsm.edu.pe', given_name: 'Ana María', family_name: 'Pérez López',
    }))))
    sql.mockResolvedValue([{ recorded: true }])
    expect(await recordGoogleLogin(auth('oauth'), session, email, 'provider-token')).toEqual({
      sessionId: 'session-id', firstName: 'Ana María', lastName: 'Pérez López',
    })
    expect(sql).toHaveBeenCalledOnce()
  })

  it('leaves a missing attribute empty and never uses a full name as fallback', async () => {
    vi.stubEnv('MC_INSTITUTIONAL_WRITER_URL', 'postgresql://mc_institutional_writer:local@127.0.0.1:54322/postgres')
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      sub: 'provider-id', email, email_verified: true, hd: 'unmsm.edu.pe', given_name: 'Ana', name: 'Ana Pérez',
    }))))
    sql.mockResolvedValue([{ recorded: true }])
    expect(await recordGoogleLogin(auth('oauth'), session, email, 'provider-token')).toMatchObject({ firstName: 'Ana', lastName: '' })
  })

  it('does not expose names if institutional verification is rejected', async () => {
    vi.stubEnv('MC_INSTITUTIONAL_WRITER_URL', 'postgresql://mc_institutional_writer:local@127.0.0.1:54322/postgres')
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      sub: 'provider-id', email, email_verified: true, hd: 'unmsm.edu.pe', given_name: 'Ana',
    }))))
    sql.mockResolvedValue([{ recorded: false }])
    expect(await recordGoogleLogin(auth('oauth'), session, email, 'provider-token')).toBe(false)
  })

  it('keeps OTP recording independent of Google UserInfo', async () => {
    vi.stubEnv('MC_INSTITUTIONAL_WRITER_URL', 'postgresql://mc_institutional_writer:local@127.0.0.1:54322/postgres')
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    sql.mockResolvedValue([{ recorded: true }])
    expect(await recordOtpLogin(auth('otp'), session, email)).toBe(true)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('accepts mixed-case verified JWT email for OTP and rejects a different address', async () => {
    vi.stubEnv('MC_INSTITUTIONAL_WRITER_URL', 'postgresql://mc_institutional_writer:local@127.0.0.1:54322/postgres')
    sql.mockResolvedValue([{ recorded: true }])
    const mixed = { getClaims: vi.fn().mockResolvedValue({ data: { claims: {
      sub: 'user-id', email: 'TeSt@UNMSM.EDU.PE', session_id: 'session-id', amr: [{ method: 'otp' }],
    } }, error: null }) } as unknown as SupabaseClient['auth']
    expect(await recordOtpLogin(mixed, session, email)).toBe(true)
    expect(await recordOtpLogin(mixed, session, 'different@unmsm.edu.pe')).toBe(false)
  })

  it('matches mixed-case Google UserInfo and JWT emails', async () => {
    vi.stubEnv('MC_INSTITUTIONAL_WRITER_URL', 'postgresql://mc_institutional_writer:local@127.0.0.1:54322/postgres')
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      sub: 'provider-id', email: 'TEST@unmsm.edu.pe', email_verified: true, hd: 'unmsm.edu.pe',
    }))))
    sql.mockResolvedValue([{ recorded: true }])
    const mixed = { getClaims: vi.fn().mockResolvedValue({ data: { claims: {
      sub: 'user-id', email: 'TeSt@UNMSM.EDU.PE', session_id: 'session-id', amr: [{ method: 'oauth' }],
    } }, error: null }) } as unknown as SupabaseClient['auth']
    expect(await recordGoogleLogin(mixed, session, email, 'provider-token')).toMatchObject({ sessionId: 'session-id' })
  })
})
