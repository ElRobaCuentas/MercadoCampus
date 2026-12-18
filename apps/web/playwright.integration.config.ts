import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import { parseEnv } from 'node:util'
import { defineConfig, devices } from '@playwright/test'
import { validateSupabaseEnv } from './src/lib/supabase/env'

const root = resolve(__dirname, '../..')
const cli = resolve(root, 'node_modules/supabase/dist/supabase.js')
const fixtureUrl = 'http://127.0.0.1:3101'

function localSupabaseEnv() {
  let output: string
  try {
    output = execFileSync(process.execPath, [cli, 'status', '-o', 'env'], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 15_000,
    })
  } catch {
    throw new Error('No se pudo consultar Supabase local. Inicia el stack antes de ejecutar la integración.')
  }

  const { API_URL, PUBLISHABLE_KEY } = parseEnv(output)
  const { url, key } = validateSupabaseEnv(API_URL, PUBLISHABLE_KEY)
  if (url.origin !== 'http://127.0.0.1:54321' || url.pathname !== '/') {
    throw new Error('La integración requiere la API local de MercadoCampus en 127.0.0.1:54321.')
  }

  return {
    NEXT_PUBLIC_SUPABASE_URL: url.origin,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key,
  }
}

export default defineConfig({
  testDir: './tests/integration',
  outputDir: './test-results/integration',
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  use: { ...devices['Desktop Chrome'], baseURL: fixtureUrl },
  webServer: {
    command: 'next dev tests/integration/fixture --hostname 127.0.0.1 --port 3101',
    port: 3101,
    reuseExistingServer: false,
    timeout: 120_000,
    env: localSupabaseEnv(),
  },
})
