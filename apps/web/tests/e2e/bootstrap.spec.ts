import { test, expect } from '@playwright/test'

test('the application loads successfully', async ({ page }) => {
  const response = await page.goto('/')

  expect(response?.status()).toBe(200)
  await expect(page.getByRole('heading', { name: 'MercadoCampus' })).toBeVisible()
  await expect(page.getByRole('main')).toHaveCSS('display', 'grid')
})
