import { AuthApiError, AuthSessionMissingError } from '@supabase/supabase-js'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AccessView } from '@/lib/access/contract'
import { classifyAccount, decideOperation, getAccessRedirect, getSafeReturnPath } from '@/lib/access/policy'
import { authorizeAccess, getAccessView, resolveAccess } from '@/lib/access/server'

const { getUser, getClaims, from, select, maybeSingle, rpc, single } = vi.hoisted(() => ({
  getUser: vi.fn(), getClaims: vi.fn(), from: vi.fn(), select: vi.fn(), maybeSingle: vi.fn(), rpc: vi.fn(), single: vi.fn(),
}))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth: { getUser, getClaims }, from, rpc }) }))

const timestamp = '2026-12-20T00:00:00Z'
const active = { participation_status: 'active', onboarding_completed_at: timestamp, deactivated_at: null } as const
const restricted = { ...active, participation_status: 'restricted' } as const
const suspended = { ...active, participation_status: 'suspended' } as const
const identity = { id: 'user-one', email: 'fixture@unmsm.edu.pe' }

beforeEach(() => {
  vi.resetAllMocks()
  getUser.mockResolvedValue({ data: { user: identity }, error: null })
  getClaims.mockResolvedValue({ data: null, error: null })
  from.mockReturnValue({ select })
  select.mockReturnValue({ maybeSingle })
  maybeSingle.mockResolvedValue({ data: active, error: null })
  rpc.mockReturnValue({ single })
  single.mockResolvedValue({ data: { session_live: true, institutional_current: true }, error: null })
})

describe('server access resolution', () => {
  it('treats anonymous Auth users as visitors without consulting the account or evidence', async () => {
    const readEvidence = vi.fn()
    getUser.mockResolvedValue({ data: { user: { ...identity, is_anonymous: true } }, error: null })
    expect(await authorizeAccess('marketplace', readEvidence)).toMatchObject({ ok: false, status: 401 })
    expect(from).not.toHaveBeenCalled()
    expect(readEvidence).not.toHaveBeenCalled()
  })

  it.each([[active, true], [restricted, false]] as const)(
    'reaches marketplace through the resolver with trusted evidence for %o', async (account, canPublish) => {
      const readEvidence = vi.fn().mockResolvedValue({ userId: identity.id, email: identity.email })
      maybeSingle.mockResolvedValue({ data: account, error: null })
      expect(await getAccessView(readEvidence)).toEqual({
        ok: true, access: { kind: 'marketplace', entry: '/inicio', canCreateOrPublishNewOffer: canPublish },
      })
      expect(readEvidence).toHaveBeenCalledExactlyOnceWith(identity.id)
      expect(await authorizeAccess('marketplace', readEvidence)).toMatchObject({ ok: true })
      expect((await authorizeAccess('create_or_publish_offer', readEvidence)).ok).toBe(canPublish)
    },
  )

  it.each([null, { userId: 'another-user', email: identity.email }, { userId: identity.id, email: 'old@unmsm.edu.pe' }])(
    'denies an active account when evidence is missing or does not match: %o', async (evidence) => {
      const readEvidence = vi.fn().mockResolvedValue(evidence)
      expect(await authorizeAccess('marketplace', readEvidence)).toMatchObject({
        ok: false, status: 403, access: { kind: 'institutional_access_unavailable' },
      })
    },
  )

  it('checks institutional evidence before deactivation and onboarding', async () => {
    const readEvidence = vi.fn().mockResolvedValue({ userId: identity.id, email: identity.email })
    const incomplete = { ...active, onboarding_completed_at: null }
    maybeSingle.mockResolvedValue({ data: { ...incomplete, deactivated_at: timestamp }, error: null })
    expect(await getAccessView()).toMatchObject({ access: { kind: 'institutional_access_unavailable' } })
    expect(await getAccessView(readEvidence)).toMatchObject({ access: { kind: 'deactivated' } })
    maybeSingle.mockResolvedValue({ data: incomplete, error: null })
    expect(await getAccessView(readEvidence)).toMatchObject({ access: { kind: 'registration_required' } })
  })

  it('treats an evidence lookup failure as a technical error and denies the operation', async () => {
    const readEvidence = vi.fn().mockRejectedValue(new Error('Unavailable'))
    expect(await resolveAccess(readEvidence)).toEqual({ ok: false, reason: 'evidence_unavailable' })
    expect(await authorizeAccess('marketplace', readEvidence)).toEqual({ ok: false, status: 503, access: null })
  })

  it.each([new AuthSessionMissingError(), new AuthApiError('bad JWT', 401, 'bad_jwt')])(
    'denies access without a valid session and skips the DB', async (error) => {
      getUser.mockResolvedValue({ data: { user: null }, error })
      expect(await authorizeAccess('marketplace')).toMatchObject({ ok: false, status: 401 })
      expect(from).not.toHaveBeenCalled()
    },
  )

  it('distinguishes a missing account and delegates ownership to RLS', async () => {
    maybeSingle.mockResolvedValue({ data: null, error: null })
    expect(await resolveAccess()).toEqual({
      ok: true, account: 'missing', access: { kind: 'institutional_access_unavailable', entry: null },
    })
    expect(from).toHaveBeenCalledExactlyOnceWith('accounts')
    expect(select).toHaveBeenCalledExactlyOnceWith('onboarding_completed_at,participation_status,deactivated_at')
    expect(maybeSingle).toHaveBeenCalledExactlyOnceWith()
  })

  it('does not infer eligibility from a confirmed-looking email, metadata or active account', async () => {
    getUser.mockResolvedValue({ data: { user: {
      id: 'user-one', email: 'fixture@unmsm.edu.pe', email_confirmed_at: timestamp,
      user_metadata: { institutional_eligibility: 'confirmed' },
    } }, error: null })
    expect(await authorizeAccess('marketplace')).toMatchObject({
      ok: false, status: 403, access: { kind: 'institutional_access_unavailable' },
    })
  })

  it('shows the suspension notice even if onboarding, deactivation and eligibility coexist', async () => {
    const readEvidence = vi.fn().mockRejectedValue(new Error('Unavailable'))
    maybeSingle.mockResolvedValue({ data: { ...suspended, deactivated_at: timestamp, onboarding_completed_at: null }, error: null })
    expect(await getAccessView(readEvidence)).toEqual({ ok: true, access: { kind: 'suspended', entry: '/cuenta/suspendida' } })
    expect(await authorizeAccess('suspension_notice', readEvidence)).toMatchObject({ ok: true })
    expect(readEvidence).not.toHaveBeenCalled()
    expect(await authorizeAccess('marketplace')).toMatchObject({ ok: false, status: 403 })
  })

  it('reports Auth service failures separately from anonymous sessions', async () => {
    const readEvidence = vi.fn()
    getUser.mockResolvedValue({ data: { user: null }, error: new AuthApiError('unavailable', 503, undefined) })
    expect(await resolveAccess(readEvidence)).toEqual({ ok: false, reason: 'identity_unavailable' })
    expect(await authorizeAccess('marketplace')).toEqual({ ok: false, status: 503, access: null })
    expect(from).not.toHaveBeenCalled()
    expect(readEvidence).not.toHaveBeenCalled()
  })

  it('denies access on query errors and malformed rows', async () => {
    maybeSingle.mockResolvedValueOnce({ data: null, error: { code: '42501' } })
      .mockResolvedValueOnce({ data: { ...active, participation_status: 'unexpected' }, error: null })
    expect(await resolveAccess()).toEqual({ ok: false, reason: 'account_unavailable' })
    expect(await getAccessView()).toEqual({ ok: false })
  })
})

describe('access decisions with fictional institutional evidence', () => {
  it.each([
    [null, 'registration_required'],
    [{ ...active, onboarding_completed_at: null }, 'registration_required'],
    [{ ...active, deactivated_at: timestamp }, 'deactivated'],
    [suspended, 'suspended'],
  ] as const)('resolves account %o to %s', (account, kind) => {
    const access = classifyAccount(account, 'confirmed')
    expect(access.kind).toBe(kind)
    expect(decideOperation({ ok: true, account: account ? 'present' : 'missing', access }, 'marketplace'))
      .toMatchObject({ ok: false, status: 403 })
  })

  it.each([[active, true], [restricted, false]] as const)('separates marketplace entry from publishing for %o', (account, canPublish) => {
    const access = classifyAccount(account, 'confirmed')
    expect(access).toEqual({ kind: 'marketplace', entry: '/inicio', canCreateOrPublishNewOffer: canPublish })
    const decision = { ok: true, account: 'present', access } as const
    expect(decideOperation(decision, 'marketplace').ok).toBe(true)
    expect(decideOperation(decision, 'create_or_publish_offer').ok).toBe(canPublish)
    expect(decideOperation(decision, 'suspension_notice')).toMatchObject({ ok: false, status: 403 })
  })
})

describe('native institutional evidence', () => {
  const claims = { sub: identity.id, email: identity.email, session_id: 'test-session' }
  const google = { user_id: identity.id, provider: 'google', identity_data: {
    email: identity.email, email_verified: true, custom_claims: { hd: 'unmsm.edu.pe' },
  } }

  beforeEach(() => {
    getUser.mockResolvedValue({ data: { user: { ...identity, email_confirmed_at: timestamp, identities: [google] } }, error: null })
  })

  it.each(['otp', 'oauth'])('authorizes an eligible active account with %s', async (method) => {
    getClaims.mockResolvedValue({ data: { claims: { ...claims, amr: [{ method }] } }, error: null })
    expect(await authorizeAccess('marketplace')).toMatchObject({ ok: true })
  })

  it('matches mixed-case Auth, JWT and Google identity emails without accepting another address', async () => {
    getUser.mockResolvedValue({ data: { user: { ...identity, email: 'Fixture@UNMSM.EDU.PE', email_confirmed_at: timestamp,
      identities: [{ ...google, identity_data: { ...google.identity_data, email: 'FIXTURE@unmsm.edu.pe' } }],
    } }, error: null })
    getClaims.mockResolvedValue({ data: { claims: { ...claims, email: 'fIxTuRe@unmsm.edu.pe', amr: [{ method: 'oauth' }] } }, error: null })
    expect(await authorizeAccess('marketplace')).toMatchObject({ ok: true })
    getClaims.mockResolvedValue({ data: { claims: { ...claims, email: 'different@unmsm.edu.pe', amr: [{ method: 'oauth' }] } }, error: null })
    expect(await authorizeAccess('marketplace')).toMatchObject({ ok: false, status: 403 })
  })

  it('denies expired institutional eligibility without interpreting it as suspension', async () => {
    single.mockResolvedValue({ data: { session_live: true, institutional_current: false }, error: null })
    getClaims.mockResolvedValue({ data: { claims: { ...claims, amr: [{ method: 'otp' }] } }, error: null })
    expect(await authorizeAccess('marketplace')).toMatchObject({ ok: false, status: 403, access: { kind: 'institutional_reverification_required' } })
    maybeSingle.mockResolvedValue({ data: suspended, error: null })
    expect(await getAccessView()).toMatchObject({ access: { kind: 'suspended' } })
  })

  it('denies a revoked session even if the account has current verification', async () => {
    single.mockResolvedValue({ data: { session_live: false, institutional_current: true }, error: null })
    expect(await authorizeAccess('marketplace')).toMatchObject({ ok: false, status: 401 })
    expect(from).not.toHaveBeenCalled()
  })

  it.each([
    { ...claims, amr: [{ method: 'password' }] },
    { ...claims, amr: [{ method: 'recovery' }] },
    { ...claims, amr: [{ method: 'otp' }, { method: 'password' }] },
    { ...claims, sub: 'another-user', amr: [{ method: 'otp' }] },
    { ...claims, email: 'old@unmsm.edu.pe', amr: [{ method: 'otp' }] },
  ])('denies an unsupported or mismatched session', async (sessionClaims) => {
    getClaims.mockResolvedValue({ data: { claims: sessionClaims }, error: null })
    expect(await authorizeAccess('marketplace')).toMatchObject({ ok: false, status: 403 })
  })

  it('denies Google without Workspace evidence on the linked identity, even if present in user metadata', async () => {
    getUser.mockResolvedValue({ data: { user: { ...identity, email_confirmed_at: timestamp,
      identities: [{ ...google, identity_data: { ...google.identity_data, custom_claims: {} } }],
      user_metadata: { custom_claims: { hd: 'unmsm.edu.pe' } },
    } }, error: null })
    getClaims.mockResolvedValue({ data: { claims: { ...claims, amr: [{ method: 'oauth' }] } }, error: null })
    expect(await authorizeAccess('marketplace')).toMatchObject({ ok: false, status: 403 })
  })

  it('preserves technical failure when claims cannot be verified', async () => {
    getClaims.mockResolvedValue({ data: null, error: new AuthApiError('unavailable', 503, undefined) })
    expect(await authorizeAccess('marketplace')).toMatchObject({ ok: false, status: 503 })
  })
})

describe('internal navigation', () => {
  const marketplace: AccessView = { kind: 'marketplace', entry: '/inicio', canCreateOrPublishNewOffer: true }
  const suspension: AccessView = { kind: 'suspended', entry: '/cuenta/suspendida' }

  it('uses only existing destinations and avoids loops', () => {
    expect(getAccessRedirect(suspension, '/inicio')).toBe('/cuenta/suspendida')
    expect(getAccessRedirect(suspension, '/cuenta/suspendida')).toBeNull()
    expect(getAccessRedirect({ kind: 'anonymous', entry: '/acceso' }, '/inicio')).toBe('/acceso')
    expect(getSafeReturnPath('/inicio', marketplace, '/acceso')).toBeNull()
    expect(getSafeReturnPath('/inicio', marketplace, '/acceso', ['/inicio'])).toBe('/inicio')
    expect(getSafeReturnPath('/inicio', suspension, '/acceso', ['/inicio'])).toBeNull()
  })

  it.each(['https://example.test/inicio', '//example.test', '/\\example.test', '/%2finicio', '/inicio?next=//example.test'])('rejects unsafe return destination %s', (target) => {
    expect(getSafeReturnPath(target, marketplace, '/acceso', ['/inicio'])).toBeNull()
  })
})
