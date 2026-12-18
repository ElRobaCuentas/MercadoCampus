import { expect, test } from '@playwright/test'

test('los clientes de Next.js leen Storage local con la clave publicable', async ({ page, request }) => {
  const html = await request.get('/')
  expect(html.ok()).toBe(true)
  expect(await html.text()).toContain('Servidor conectado')

  await page.goto('/')
  await expect(page.getByTestId('server-status')).toHaveText('Servidor conectado')
  const response = page.waitForResponse((result) =>
    result.url() === 'http://127.0.0.1:54321/storage/v1/bucket' &&
    result.request().method() === 'GET',
  )
  await page.getByRole('button', { name: 'Comprobar navegador' }).click()
  expect((await response).ok()).toBe(true)
  await expect(page.getByRole('status')).toHaveText('Navegador conectado')
})
