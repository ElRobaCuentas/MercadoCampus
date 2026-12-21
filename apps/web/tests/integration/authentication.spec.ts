import { randomUUID } from 'node:crypto'
import { setTimeout as wait } from 'node:timers/promises'
import { combineChunks, createChunks, stringFromBase64URL, stringToBase64URL } from '@supabase/ssr'
import { expect, test, type BrowserContext } from '@playwright/test'
import { checkLocalMail, clearFixtureMessages, fixtureCode, fixtureSql, signInFixture } from './account-fixtures'
import { localSupabaseEnv } from './local-env'

async function readSession(context: BrowserContext) {
  const cookies = await context.cookies()
  const name = cookies.find((cookie) => /-auth-token(?:\.0)?$/.test(cookie.name))?.name.replace(/\.0$/, '')
  if (!name) throw new Error('Falta la cookie de sesión SSR')
  const raw = await combineChunks(name, (key) => cookies.find((cookie) => cookie.name === key)?.value)
  if (!raw?.startsWith('base64-')) throw new Error('Formato de cookie SSR inesperado')
  return { name, session: JSON.parse(stringFromBase64URL(raw.slice(7))) }
}

test('OTP en la aplicación: dominio, código inválido, reenvío y sesión renovada', async ({ page, context, baseURL }) => {
  test.setTimeout(110_000)
  checkLocalMail()
  const email = `g1-auth-${randomUUID()}@unmsm.edu.pe`
  const submitEmail = async (value: string) => {
    await page.getByLabel('Correo institucional', { exact: true }).fill(value)
    await page.getByRole('button', { name: 'Enviar código' }).click()
  }

  try {
    await page.goto('/acceso/verificar')
    await expect(page).toHaveURL('/acceso')
    await submitEmail('visitante@example.test')
    const alert = page.getByRole('main').getByRole('alert')
    await expect(alert).toContainText('Usa exclusivamente una cuenta')

    await submitEmail(email)
    await expect(page).toHaveURL('/acceso/verificar')
    const firstCode = await fixtureCode(email, 1)
    const pending = (await context.cookies()).find(({ name }) => name === 'mc-otp-email')
    if (!pending?.httpOnly) throw new Error('Falta el contexto temporal HttpOnly')
    await page.getByRole('button', { name: 'Cambiar correo' }).click()
    await expect(page).toHaveURL('/acceso')
    await page.goto('/acceso/verificar')
    await expect(page).toHaveURL('/acceso')
    // El navegador vuelve al contexto inicial para comprobar el reenvío del mismo buzón.
    await context.addCookies([pending])
    await page.goto('/acceso/verificar')
    await page.getByLabel('Código de verificación').fill(firstCode === '000000' ? '000001' : '000000')
    await page.getByRole('button', { name: 'Verificar código' }).click()
    await expect(alert).toContainText('incorrecto o ha vencido')
    await page.getByRole('button', { name: 'Reenviar código' }).click()
    await expect(alert).toContainText('Espera antes de reenviar')

    // La espera la impone Auth; la prueba no modifica sus temporizadores.
    await wait(60_000)
    await page.getByRole('button', { name: 'Reenviar código' }).click()
    await expect(page.getByRole('main').getByRole('status')).toContainText('Enviamos un nuevo código')
    await page.getByLabel('Código de verificación').fill(await fixtureCode(email, 2))
    await page.getByRole('button', { name: 'Verificar código' }).click()
    await expect(page).toHaveURL('/registro')
    await expect(page.getByRole('heading', { name: 'Completa tu registro' })).toBeVisible()
    expect((await context.cookies()).some(({ name }) => name === 'mc-otp-email')).toBe(false)

    const before = await readSession(context)
    const authEvent = () => fixtureSql(`select (a.institutional_verified_at = m.created_at)::text || ':' || a.institutional_verified_at::text from public.accounts a join auth.users u on u.id = a.auth_user_id join auth.sessions s on s.user_id = u.id join auth.mfa_amr_claims m on m.session_id = s.id where u.email = '${email}'`)
    const original = authEvent()
    expect(original.startsWith('true:')).toBe(true)
    await context.clearCookies()
    // Envejecer el metadato de la cookie fuerza al proxy a renovar con GoTrue.
    const stale = `base64-${stringToBase64URL(JSON.stringify({ ...before.session, expires_at: 1 }))}`
    await context.addCookies(createChunks(before.name, stale).map((chunk) => ({ ...chunk, url: baseURL! })))
    const response = await page.goto('/acceso')
    expect(response?.headers()['cache-control']).toContain('no-store')
    await expect(page).toHaveURL('/registro')
    const after = await readSession(context)
    expect(Number(after.session.expires_at)).toBeGreaterThan(1)
    expect(authEvent()).toBe(original)

    const env = localSupabaseEnv()
    const rpc = async (name: string, body: Record<string, string> = {}) => {
      const result = await requestRpc(env, after.session.access_token, name, body)
      expect(result.ok).toBe(true)
      return result.json()
    }
    const form = { p_first_name: 'Prueba', p_last_name: 'Local', p_birth_date: '2000-01-01', p_faculty_id: 'none',
      p_terms_version: 'local-test-v1', p_privacy_version: 'local-test-v1' }
    expect(await rpc('complete_registration', { ...form, p_terms_version: 'obsolete' })).toBe('documents_changed')
    const results = await Promise.all([rpc('complete_registration', form), rpc('complete_registration', { ...form, p_first_name: 'Otro' })])
    expect(results).toEqual(['completed', 'completed'])
    expect(fixtureSql(`select count(distinct p.account_id), count(l.*) from public.profiles p join public.legal_acceptances l using (account_id) join public.accounts a on a.id = p.account_id join auth.users u on u.id = a.auth_user_id where u.email = '${email}'`)).toBe('1|2')
    await page.goto('/registro')
    await expect(page).toHaveURL('/acceso')
    const logout = page.getByRole('button', { name: 'Cerrar sesión' })
    await logout.click()
    await expect(logout).toBeHidden()
    expect(await rpc('registration_access')).toEqual([{ session_live: false, institutional_current: true }])
    expect(await rpc('complete_registration', form)).toBe('denied')
  } finally {
    const account = `(select a.id from public.accounts a join auth.users u on u.id = a.auth_user_id where u.email = '${email}')`
    fixtureSql(`delete from public.legal_acceptances where account_id in ${account}; delete from public.profiles where account_id in ${account}; delete from public.accounts where id in ${account};`)
    fixtureSql(`DELETE FROM auth.users WHERE email = '${email}'`)
    await clearFixtureMessages([email])
  }
})

function requestRpc(env: ReturnType<typeof localSupabaseEnv>, token: string, name: string, body: Record<string, string>) {
  return fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: 'POST', headers: { apikey: env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

test('callback de Google: cancelación sin sesión y navegación interna', async ({ request }) => {
  const response = await request.get('/auth/callback?error=access_denied&next=https://example.test', { maxRedirects: 0 })
  expect(response.status()).toBe(303)
  expect(response.headers().location).toBe('http://127.0.0.1:3102/acceso?estado=google-no-completado#')
  expect(response.headers()['cache-control']).toContain('no-store')
  expect(Boolean(response.headers()['set-cookie'])).toBe(false)
})

test('vigencia vencida: recuperación OTP conserva cuenta, perfil, aceptaciones y restricción', async ({ page, context, baseURL }) => {
  test.setTimeout(110_000)
  checkLocalMail()
  const email = `g1-expiry-${randomUUID()}@unmsm.edu.pe`
  const account = `(select a.id from public.accounts a join auth.users u on u.id = a.auth_user_id where u.email = '${email}')`

  try {
    const fixture = await signInFixture(email, localSupabaseEnv())
    fixtureSql(`insert into public.accounts (auth_user_id, birth_date, participation_status, onboarding_completed_at, institutional_verified_at, institutional_verified_email)
      values ('${fixture.id}', '2000-01-01', 'restricted', now(), now() - interval '2161 hours', '${email}');
      insert into public.profiles (account_id, first_name, last_name, faculty_id) values (${account}, 'Prueba', 'Aislada', 'none');
      insert into public.legal_acceptances (account_id, kind, version)
      select ${account}, kind, version from registration_private.legal_documents where is_current and kind in ('terms', 'privacy');`)
    const snapshot = () => fixtureSql(`select json_build_object('account', a.id, 'status', a.participation_status,
      'birth', a.birth_date, 'completed', a.onboarding_completed_at, 'profile', row_to_json(p),
      'legal', (select json_agg(row_to_json(x) order by x.kind) from public.legal_acceptances x where x.account_id=a.id))
      from public.accounts a join public.profiles p on p.account_id=a.id where a.id=${account}`)
    const original = snapshot()
    expect(original).toBeTruthy()
    expect(fixtureSql(`select count(*) from public.legal_acceptances where account_id=${account}`)).toBe('2')
    await context.addCookies([...fixture.jar].map(([name, value]) => ({ name, value, url: baseURL! })))
    await page.goto('/acceso')
    await expect(page.getByRole('main').getByRole('status')).toContainText('Confirma de nuevo tu identidad institucional')
    await expect(page.getByRole('button', { name: 'Continuar con Google' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Enviar código a mi correo institucional' })).toBeVisible()
    const expired = await requestRpc(localSupabaseEnv(), fixture.session.access_token, 'registration_access', {})
    expect(await expired.json()).toEqual([{ session_live: true, institutional_current: false }])
    const denied = await requestRpc(localSupabaseEnv(), fixture.session.access_token, 'complete_registration', {
      p_first_name: 'Otra', p_last_name: 'Persona', p_birth_date: '2000-01-01', p_faculty_id: 'none',
      p_terms_version: 'local-test-v1', p_privacy_version: 'local-test-v1',
    })
    expect(await denied.json()).toBe('denied')

    // Auth exige 60 segundos entre envíos al mismo buzón.
    await wait(61_000)
    await page.getByRole('button', { name: 'Enviar código a mi correo institucional' }).click()
    await expect(page).toHaveURL('/acceso/verificar')
    await page.getByLabel('Código de verificación').fill(await fixtureCode(email, 2))
    await page.getByRole('button', { name: 'Verificar código' }).click()
    await expect(page.getByRole('main').getByRole('status')).toContainText('Tu sesión está activa')
    expect(snapshot()).toBe(original)
    expect(fixtureSql(`select (a.institutional_verified_at > now() - interval '1 minute')::text || ':' ||
      exists(select from auth.sessions s join auth.mfa_amr_claims m on m.session_id=s.id
        where s.user_id=a.auth_user_id and m.authentication_method='otp' and m.created_at=a.institutional_verified_at)::text
      from public.accounts a where a.id=${account}`)).toBe('true:true')
  } finally {
    try {
      fixtureSql(`delete from public.legal_acceptances where account_id in ${account}; delete from public.profiles where account_id in ${account}; delete from public.accounts where id in ${account}; delete from auth.users where email='${email}';`)
      expect(fixtureSql(`select count(*) from auth.users where email='${email}'`)).toBe('0')
    } finally {
      await clearFixtureMessages([email])
    }
  }
})
