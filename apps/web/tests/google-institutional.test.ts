import { describe, expect, it } from 'vitest'
import { validateGoogleIdentity } from '@/lib/auth/google-institutional'
import { stripProviderTokens } from '@/lib/auth/provider-token'

const identity = {
  sub: '100437662854098610282',
  email: 'Juan.MatiasL@unmsm.edu.pe',
  email_verified: true,
  hd: 'unmsm.edu.pe',
}

describe('validateGoogleIdentity', () => {
  it('accepts a verified institutional Google identity', () => {
    expect(validateGoogleIdentity(identity, 'juan.matiasl@unmsm.edu.pe')).toEqual({
      providerId: '100437662854098610282',
      email: 'juan.matiasl@unmsm.edu.pe',
    })
  })

  it.each([
    ['non-object', null],
    ['array', [identity]],
    ['missing subject', { ...identity, sub: undefined }],
    ['blank subject', { ...identity, sub: ' ' }],
    ['unverified email', { ...identity, email_verified: false }],
    ['string flag', { ...identity, email_verified: 'true' }],
    ['foreign domain', { ...identity, hd: 'gmail.com' }],
    ['missing hosted domain', { ...identity, hd: undefined }],
    ['external email', { ...identity, email: 'juan@example.com', hd: 'example.com' }],
  ])('rejects %s', (_, payload) => {
    expect(validateGoogleIdentity(payload, 'juan.matiasl@unmsm.edu.pe')).toBeNull()
  })

  it('requires the expected account email', () => {
    expect(validateGoogleIdentity(identity, 'otro@unmsm.edu.pe')).toBeNull()
  })
})

describe('stripProviderTokens', () => {
  it('removes provider tokens from the session payload and reports the access token', async () => {
    const captured: string[] = []
    const response = await stripProviderTokens(new Response(JSON.stringify({
      access_token: 'session-token',
      provider_token: 'google-access-token',
      provider_refresh_token: 'google-refresh-token',
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }), (token) => captured.push(token))

    expect(captured).toEqual(['google-access-token'])
    expect(response.status).toBe(200)
    expect(response.headers.get('Content-Type')).toBe('application/json')
    expect(await response.json()).toEqual({ access_token: 'session-token' })
  })

  it('preserves responses without a provider token', async () => {
    const captured: string[] = []
    const response = await stripProviderTokens(new Response(JSON.stringify({ access_token: 'session-token' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }), (token) => captured.push(token))

    expect(captured).toEqual([])
    expect(await response.json()).toEqual({ access_token: 'session-token' })
  })

  it('leaves error responses untouched', async () => {
    const captured: string[] = []
    const original = new Response(JSON.stringify({ error: 'invalid_grant', provider_token: 'ignored' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    })
    const response = await stripProviderTokens(original, (token) => captured.push(token))

    expect(response).toBe(original)
    expect(captured).toEqual([])
  })

  it('leaves non-JSON responses untouched', async () => {
    const captured: string[] = []
    const original = new Response('not-json', { status: 200 })
    const response = await stripProviderTokens(original, (token) => captured.push(token))

    expect(response).toBe(original)
    expect(captured).toEqual([])
    expect(await response.text()).toBe('not-json')
  })
})
