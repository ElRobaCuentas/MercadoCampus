import { randomUUID } from 'node:crypto'
import { setTimeout as wait } from 'node:timers/promises'
import { combineChunks, createChunks, stringFromBase64URL, stringToBase64URL } from '@supabase/ssr'
import { expect, test, type BrowserContext } from '@playwright/test'
import { checkLocalMail, clearFixtureMessages, fixtureCode, fixtureSql } from './account-fixtures'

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
    await expect(page.getByRole('status')).toContainText('Enviamos un nuevo código')
    await page.getByLabel('Código de verificación').fill(await fixtureCode(email, 2))
    await page.getByRole('button', { name: 'Verificar código' }).click()
    await expect(page).toHaveURL('/acceso')
    await expect(page.getByRole('status')).toContainText('Tu identidad institucional está verificada')
    expect((await context.cookies()).some(({ name }) => name === 'mc-otp-email')).toBe(false)

    const before = await readSession(context)
    await context.clearCookies()
    // Envejecer el metadato de la cookie fuerza al proxy a renovar con GoTrue.
    const stale = `base64-${stringToBase64URL(JSON.stringify({ ...before.session, expires_at: 1 }))}`
    await context.addCookies(createChunks(before.name, stale).map((chunk) => ({ ...chunk, url: baseURL! })))
    const response = await page.goto('/acceso')
    expect(response?.headers()['cache-control']).toContain('no-store')
    await expect(page.getByRole('status')).toContainText('Tu identidad institucional está verificada')
    const after = await readSession(context)
    expect(Number(after.session.expires_at)).toBeGreaterThan(1)
  } finally {
    fixtureSql(`DELETE FROM auth.users WHERE email = '${email}'`)
    await clearFixtureMessages([email])
  }
})

test('callback de Google: cancelación sin sesión y navegación interna', async ({ request }) => {
  const response = await request.get('/auth/callback?error=access_denied&next=https://example.test', { maxRedirects: 0 })
  expect(response.status()).toBe(303)
  expect(response.headers().location).toBe('http://127.0.0.1:3102/acceso?estado=google-no-completado#')
  expect(response.headers()['cache-control']).toContain('no-store')
  expect(Boolean(response.headers()['set-cookie'])).toBe(false)
})
