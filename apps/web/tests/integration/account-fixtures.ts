import { execFileSync } from 'node:child_process'
import { expect } from '@playwright/test'
import { createServerClient } from '@supabase/ssr'
import { localSupabaseEnv } from './local-env'

const authContainer = 'supabase_auth_MercadoCampus'
const mailContainer = 'supabase_inbucket_MercadoCampus'
const mailOrigin = 'http://127.0.0.1:54324'

export function checkLocalMail() {
  const smtp = execFileSync('docker', ['exec', authContainer, 'printenv', 'GOTRUE_SMTP_HOST', 'GOTRUE_SMTP_PORT'], { encoding: 'utf8' })
  if (smtp.trim().split(/\s+/).join(':') !== `${mailContainer}:1025`) {
    throw new Error('Auth debe entregar correo exclusivamente al Mailpit local')
  }
  const forwarding = execFileSync('docker', ['inspect', mailContainer], { encoding: 'utf8' })
  const [container] = JSON.parse(forwarding) as { Config: { Env: string[]; Cmd: string[] } }[]
  if (container.Config.Env.some((entry) => /^MP_SMTP_(FORWARD|RELAY)_CONFIG=.+/.test(entry))
      || container.Config.Cmd?.some((entry) => /smtp-(forward|relay)-config/.test(entry))) {
    throw new Error('Mailpit no debe tener reenvío ni relay configurados para la prueba')
  }
}

export function fixtureSql(sql: string) {
  return execFileSync('docker', ['exec', '-i', 'supabase_db_MercadoCampus', 'psql', '-XqAt', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', 'postgres'], {
    input: sql, encoding: 'utf8', timeout: 15_000,
  }).trim()
}

async function mail(path: string, init?: RequestInit) {
  const response = await fetch(`${mailOrigin}${path}`, { ...init, redirect: 'error', signal: AbortSignal.timeout(5000) })
  if (!response.ok) throw new Error(`Mailpit local respondió ${response.status}`)
  return response
}

export async function fixtureMessages(email: string) {
  const response = await mail(`/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`)
  const { messages } = await response.json() as { messages: { ID: string; To: { Address: string }[] }[] }
  return messages.filter(({ To }) => To.length === 1 && To[0].Address === email)
}

export async function clearFixtureMessages(emails: string[]) {
  const ids = (await Promise.all(emails.map(fixtureMessages))).flat().map(({ ID }) => ID)
  if (ids.length) {
    await mail('/api/v1/messages', {
      method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ IDs: ids }),
    })
  }
  for (const email of emails) expect(await fixtureMessages(email)).toHaveLength(0)
}

export async function fixtureCode(email: string, count: number) {
  await expect.poll(async () => (await fixtureMessages(email)).length).toBe(count)
  const [message] = await fixtureMessages(email)
  const { HTML, Text } = await (await mail(`/api/v1/message/${encodeURIComponent(message.ID)}`)).json() as { HTML: string; Text: string }
  const token = HTML?.match(/>\s*(\d{6})\s*<\//)?.[1] ?? Text?.match(/\b\d{6}\b/)?.[0]
  if (!token) throw new Error('Mailpit no devolvió un código OTP de la plantilla')
  return token
}

export async function signInFixture(email: string, env: ReturnType<typeof localSupabaseEnv>) {
  const jar = new Map<string, string>()
  const url = env.NEXT_PUBLIC_SUPABASE_URL
  const client = createServerClient(url, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    global: { fetch: (input, init) => fetch(input, { ...init, redirect: 'error' }) },
    cookies: {
      getAll: () => Array.from(jar, ([name, value]) => ({ name, value })),
      setAll: (items) => {
        for (const { name, value, options } of items) {
          if (options.maxAge === 0) jar.delete(name)
          else jar.set(name, value)
        }
      },
    },
  })
  const sent = await client.auth.signInWithOtp({ email })
  if (sent.error) throw new Error(`Falló el envío OTP local: ${sent.error.code}`)
  const token = await fixtureCode(email, 1)
  const { data, error } = await client.auth.verifyOtp({ type: 'email', email, token })
  if (error || !data.session || !data.user || data.user.email !== email || !data.user.email_confirmed_at) {
    throw new Error(`Falló la verificación OTP local: ${error?.code ?? 'sesión ausente'}`)
  }
  if (!/^[0-9a-f-]{36}$/.test(data.user.id) || !jar.size) throw new Error('Fixture Auth incompleta')
  return { id: data.user.id, email, client, jar, session: data.session }
}
