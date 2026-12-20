import { readFile } from 'node:fs/promises'
import { combineChunks, stringFromBase64URL } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { decideOperation, getAccessRedirect } from '@/lib/access/policy'
import { resolveAccess } from '@/lib/access/server'

export async function GET() {
  // Leer la solicitud antes de que el cliente de Auth pueda renovar por su cuenta.
  const store = await cookies()
  const key = store.getAll().find(({ name }) => /^sb-.*-auth-token(?:\.0)?$/.test(name))?.name.replace(/\.0$/, '')
  const raw = key && await combineChunks(key, (name) => store.get(name)?.value)
  const sessionExpiry = raw ? JSON.parse(raw.startsWith('base64-') ? stringFromBase64URL(raw.slice(7)) : raw).expires_at : null

  const resolution = await resolveAccess(async (userId) => {
    const path = process.env.G1_TEST_EVIDENCE_PATH
    if (!path) throw new Error('Falta el archivo de evidencias del arnés')
    const evidence: Record<string, string> = JSON.parse(await readFile(path, 'utf8'))
    return Object.hasOwn(evidence, userId) ? { userId, email: evidence[userId] } : null
  })
  const marketplace = decideOperation(resolution, 'marketplace')
  return Response.json({
    resolution,
    marketplace,
    publish: decideOperation(resolution, 'create_or_publish_offer'),
    notice: decideOperation(resolution, 'suspension_notice'),
    redirect: resolution.ok ? getAccessRedirect(resolution.access, '/access-check') : null,
    sessionExpiry,
  }, { status: marketplace.ok ? 200 : marketplace.status })
}
