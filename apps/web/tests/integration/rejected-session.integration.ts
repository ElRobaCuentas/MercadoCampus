import { randomUUID } from 'node:crypto'
import { afterEach, expect, it, vi } from 'vitest'
import { checkLocalMail, clearFixtureMessages, fixtureSql, signInFixture } from './account-fixtures'
import { localSupabaseEnv } from './local-env'

vi.mock('server-only', () => ({}))
import { revokeRejectedSession } from '@/lib/auth/revoke-rejected-session'

afterEach(() => vi.unstubAllEnvs())

it('revokes only the rejected local Auth session', async () => {
  checkLocalMail()
  const first = `g1-revoke-a-${randomUUID()}@unmsm.edu.pe`
  const second = `g1-revoke-b-${randomUUID()}@unmsm.edu.pe`
  const otherSession = randomUUID()
  try {
    const env = localSupabaseEnv()
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', env.NEXT_PUBLIC_SUPABASE_URL)
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)
    const original = await signInFixture(first, env)
    const rejected = await signInFixture(second, env)
    const originalClaims = await original.client.auth.getClaims(original.session.access_token)
    const rejectedClaims = await rejected.client.auth.getClaims(rejected.session.access_token)
    const originalId = originalClaims.data?.claims.session_id
    const rejectedId = rejectedClaims.data?.claims.session_id
    if (typeof originalId !== 'string' || typeof rejectedId !== 'string' ||
        !/^[0-9a-f-]{36}$/.test(originalId) || !/^[0-9a-f-]{36}$/.test(rejectedId)) throw new Error('Sesiones ficticias inválidas')
    fixtureSql(`insert into auth.sessions(id,user_id) values ('${otherSession}','${rejected.id}')`)

    await revokeRejectedSession(rejected.session.access_token)
    expect(fixtureSql(`select count(*) from auth.sessions where id='${rejectedId}'`)).toBe('0')
    expect(fixtureSql(`select count(*) from auth.sessions where id in ('${originalId}','${otherSession}')`)).toBe('2')
    const refreshed = await rejected.client.auth.refreshSession({ refresh_token: rejected.session.refresh_token })
    expect(Boolean(refreshed.error)).toBe(true)
  } finally {
    try {
      fixtureSql(`delete from auth.users where email in ('${first}','${second}')`)
      expect(fixtureSql(`select count(*) from auth.users where email in ('${first}','${second}')`)).toBe('0')
    } finally {
      await clearFixtureMessages([first, second])
    }
  }
}, 45_000)
