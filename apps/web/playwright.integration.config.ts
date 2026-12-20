import { defineConfig, devices } from '@playwright/test'
import { evidencePath, localSupabaseEnv } from './tests/integration/local-env'

const fixtureUrl = 'http://127.0.0.1:3101'

export default defineConfig({
  testDir: './tests/integration',
  testIgnore: '**/authentication.spec.ts',
  outputDir: './test-results/integration',
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  use: { ...devices['Desktop Chrome'], baseURL: fixtureUrl },
  webServer: {
    command: 'next dev tests/integration/fixture --hostname 127.0.0.1 --port 3101',
    port: 3101,
    reuseExistingServer: false,
    timeout: 120_000,
    env: { ...localSupabaseEnv(), G1_TEST_EVIDENCE_PATH: evidencePath },
  },
})
