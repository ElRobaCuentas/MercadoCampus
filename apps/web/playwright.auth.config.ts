import { defineConfig, devices } from '@playwright/test'
import { localSupabaseEnv } from './tests/integration/local-env'

const origin = 'http://127.0.0.1:3102'

export default defineConfig({
  testDir: './tests/integration',
  testMatch: '**/authentication.spec.ts',
  outputDir: './test-results/auth',
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  use: { ...devices['Desktop Chrome'], baseURL: origin },
  webServer: {
    command: 'next dev --hostname 127.0.0.1 --port 3102',
    url: origin,
    reuseExistingServer: false,
    timeout: 120_000,
    env: { ...localSupabaseEnv(), APP_ORIGIN: origin },
  },
})
