import { randomUUID } from 'node:crypto'
import { mkdir, unlink, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { createChunks, stringToBase64URL } from '@supabase/ssr'
import { expect, test, type APIRequestContext } from '@playwright/test'
import { checkLocalMail, clearFixtureMessages, fixtureSql, signInFixture } from './account-fixtures'
import { evidencePath, localSupabaseEnv } from './local-env'

type Identity = Awaited<ReturnType<typeof signInFixture>>
type Status = 'active' | 'restricted' | 'suspended'

function setAccount(user: Identity, status: Status, complete: boolean, deactivated = false) {
  expect(fixtureSql(`
    INSERT INTO public.accounts (auth_user_id, participation_status, onboarding_completed_at, deactivated_at)
    SELECT id, '${status}', ${complete ? 'now()' : 'null'}, ${deactivated ? 'now()' : 'null'}
    FROM auth.users WHERE id = '${user.id}' AND email = '${user.email}'
    ON CONFLICT (auth_user_id) DO UPDATE SET participation_status = excluded.participation_status,
      onboarding_completed_at = excluded.onboarding_completed_at, deactivated_at = excluded.deactivated_at
    RETURNING 1;
  `)).toBe('1')
}

const cookieHeader = (cookies: Iterable<{ name: string; value: string }>) =>
  Array.from(cookies, ({ name, value }) => `${name}=${encodeURIComponent(value)}`).join('; ')

function get(request: APIRequestContext, path: string, user?: Identity) {
  return request.get(path, {
    maxRedirects: 0,
    headers: user ? { cookie: cookieHeader(Array.from(user.jar, ([name, value]) => ({ name, value }))) } : {},
  })
}

test('G1-01: autorización con dos sesiones OTP reales', async ({ request, playwright }) => {
  test.setTimeout(90_000)
  checkLocalMail()
  const env = localSupabaseEnv()
  const suffix = randomUUID()
  const emails = ['a', 'b'].map((key) => `g1-${key}-${suffix}@unmsm.edu.pe`)
  const selection = `email IN ('${emails.join("','")}')`
  expect(fixtureSql(`SELECT count(*) FROM auth.users WHERE ${selection}`)).toBe('0')
  await mkdir(dirname(evidencePath), { recursive: true })
  let evidenceCreated = false
  const writeEvidence = async (data: Record<string, string>) => {
    await writeFile(evidencePath, JSON.stringify(data), { flag: evidenceCreated ? 'w' : 'wx' })
    evidenceCreated = true
  }

  async function access(status: number, kind: string, user?: Identity) {
    const response = await get(request, '/access-check', user)
    expect(response.status()).toBe(status)
    const result = await response.json()
    expect(result.resolution).toMatchObject({ ok: true, access: { kind } })
    return result
  }

  try {
    await writeEvidence({})
    await test.step('01 · visitante: 401 y página pública disponible', async () => {
      await access(401, 'anonymous')
      const publicPage = await get(request, '/')
      expect(publicPage.status()).toBe(200)
      expect(await publicPage.text()).toContain('El mercado universitario de la UNMSM está en preparación.')
    })
    const a = await signInFixture(emails[0], env)
    const b = await signInFixture(emails[1], env)
    const evidence = { [a.id]: a.email, [b.id]: b.email }
    await writeEvidence(evidence)

    await test.step('02 · identidad sin cuenta: registro requerido, sin redirección prematura', async () => {
      const result = await access(403, 'registration_required', a)
      expect(result.resolution).toMatchObject({ account: 'missing', access: { entry: '/registro' } })
      expect(result.redirect).toBeNull()
    })
    await test.step('03 · cuenta incompleta: sin marketplace', async () => {
      setAccount(a, 'active', false)
      expect((await access(403, 'registration_required', a)).resolution.account).toBe('present')
    })
    await test.step('04 y 05 · cuenta activa publica; restringida solo entra', async () => {
      setAccount(a, 'active', true)
      setAccount(b, 'restricted', true)
      for (const [user, canPublish] of [[a, true], [b, false]] as const) {
        const result = await access(200, 'marketplace', user)
        expect(result.resolution.access).toMatchObject({ entry: '/inicio', canCreateOrPublishNewOffer: canPublish })
        expect(result.publish.ok).toBe(canPublish)
        expect(result.redirect).toBeNull()
      }
    })
    await test.step('10 · RLS: cada sesión solo lee su fila', async () => {
      for (const [user, own, foreign] of [[a, 'active', 'restricted'], [b, 'restricted', 'active']] as const) {
        const rows = user.client.from('accounts').select('participation_status')
        expect(await rows).toMatchObject({ error: null, data: [{ participation_status: own }] })
        expect(await user.client.from('accounts').select('participation_status').eq('participation_status', foreign))
          .toMatchObject({ error: null, data: [] })
      }
    })
    await test.step('09 · evidencia ausente o discordante: 403', async () => {
      await writeEvidence({ [b.id]: b.email })
      await access(403, 'institutional_access_unavailable', a)
      await writeEvidence({ ...evidence, [a.id]: b.email })
      await access(403, 'institutional_access_unavailable', a)
      await writeEvidence(evidence)
    })
    await test.step('06, 07 y 08 · suspensión, desactivación y precedencia', async () => {
      setAccount(a, 'suspended', true)
      expect((await access(403, 'suspended', a)).notice.ok).toBe(true)
      setAccount(a, 'active', true, true)
      const result = await access(403, 'deactivated', a)
      expect(result.resolution.access.entry).toBe('/cuenta/reactivar')
      expect(result.redirect).toBeNull()
      setAccount(a, 'suspended', true, true)
      expect((await access(403, 'suspended', a)).redirect).toBe('/cuenta/suspendida')
    })
    await test.step('11 · URL directa: aviso solo para la cuenta suspendida', async () => {
      for (const user of [undefined, b, a]) {
        const response = await get(request, '/cuenta/suspendida', user)
        expect(response.status()).toBe(user === a ? 200 : 404)
        expect((await response.text()).includes('Tu cuenta está suspendida')).toBe(user === a)
      }
      expect((await get(request, '/', a)).status()).toBe(200)
    })
    await test.step('12 · GoTrue renueva y el proxy propaga la cookie a servidor y cliente', async () => {
      const context = await playwright.request.newContext({ baseURL: 'http://127.0.0.1:3101', maxRedirects: 0 })
      try {
        const cookieKey = [...b.jar.keys()].find((name) => /-auth-token(?:\.0)?$/.test(name))?.replace(/\.0$/, '')
        if (!cookieKey) throw new Error('Falta la cookie de sesión del fixture')
        // Envejecer solo el metadato local, sin modificar los tokens emitidos por Auth.
        const stale = createChunks(cookieKey, `base64-${stringToBase64URL(JSON.stringify({ ...b.session, expires_at: 1 }))}`)
        const response = await context.get('/access-check', { headers: { cookie: cookieHeader(stale) } })
        expect(response.status()).toBe(200)
        const result = await response.json()
        expect(result.sessionExpiry).toBeGreaterThan(Math.floor(Date.now() / 1000))
        expect(response.headersArray().some(({ name }) => name.toLowerCase() === 'set-cookie')).toBe(true)
        expect(response.headers()['cache-control']).toContain('no-store')
        expect((await context.get('/access-check')).status()).toBe(200)
      } finally {
        await context.dispose()
      }
    })
  } finally {
    await test.step('limpieza · solo registros de esta corrida y sus correos', async () => {
      const cleanup = await Promise.allSettled([
        Promise.resolve().then(() => {
          fixtureSql(`BEGIN;
            DELETE FROM public.accounts WHERE auth_user_id IN (SELECT id FROM auth.users WHERE ${selection});
            DELETE FROM auth.users WHERE ${selection};
            COMMIT;`)
          expect(fixtureSql(`SELECT count(*) FROM auth.users WHERE ${selection}`)).toBe('0')
        }),
        clearFixtureMessages(emails),
        evidenceCreated ? unlink(evidencePath) : Promise.resolve(),
      ])
      for (const result of cleanup) if (result.status === 'rejected') throw result.reason
    })
  }
})
