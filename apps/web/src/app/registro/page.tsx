import { redirect } from 'next/navigation'
import { getAccessRedirect } from '@/lib/access/policy'
import { getAccessView } from '@/lib/access/server'
import { createClient } from '@/lib/supabase/server'
import { readRegistrationPrefill } from '@/lib/auth/registration-prefill'
import { signOut } from '../acceso/actions'
import { completeRegistration } from './actions'

const messages = {
  invalid: 'Revisa los datos y confirma ambos documentos.',
  documents: 'Los documentos cambiaron. Léelos y confirma las versiones actuales.',
  unavailable: 'No pudimos completar el registro. Inténtalo nuevamente.',
}

type Document = { kind: string; version: string; body: string }
type Faculty = { id: string; name: string }

export default async function RegistrationPage({ searchParams }: { searchParams: Promise<{ estado?: string }> }) {
  const view = await getAccessView()
  if (!view.ok) redirect('/acceso?estado=indisponible')
  if (view.access.kind !== 'registration_required') redirect(getAccessRedirect(view.access, '/registro') ?? '/acceso')

  const supabase = await createClient()
  const [{ data: { user } }, verified, documents, faculties, { estado }] = await Promise.all([
    supabase.auth.getUser(), supabase.auth.getClaims(),
    supabase.rpc('registration_documents'),
    supabase.from('faculties').select('id,name').order('display_order').returns<Faculty[]>(), searchParams,
  ])
  const claims = verified.data?.claims
  const method = claims?.amr?.[0]
  const sessionId = !verified.error && claims?.sub === user?.id && claims?.amr?.length === 1 &&
    typeof method === 'object' && method.method === 'oauth' && typeof claims.session_id === 'string'
    ? claims.session_id : undefined
  const { firstName, lastName } = await readRegistrationPrefill(sessionId)
  const initials = `${Array.from(firstName.trim())[0] ?? ''}${Array.from(lastName.trim())[0] ?? ''}`.toUpperCase() || 'MC'
  const legal: Document[] = Array.isArray(documents.data) ? documents.data : []
  const terms = legal.find(({ kind }) => kind === 'terms')
  const privacy = legal.find(({ kind }) => kind === 'privacy')
  const message = estado && Object.hasOwn(messages, estado) ? messages[estado as keyof typeof messages] : null

  return <main className="mx-auto grid max-w-lg gap-5 px-6 py-10">
    <h1 className="text-3xl font-bold">Completa tu registro</h1>
    {message && <p role="alert">{message}</p>}
    {!user?.email || !terms || !privacy || !faculties.data?.length ? <p role="status">El registro no está disponible en este entorno.</p> :
      <form action={completeRegistration} className="grid gap-4">
        <p aria-hidden="true" className="w-fit rounded-full border px-3 py-2 font-semibold">{initials}</p>
        <p>Correo institucional verificado: <strong>{user.email}</strong></p>
        <p>Utiliza tus nombres, apellidos y fecha de nacimiento reales. No podrás modificarlos directamente después del registro.</p>
        <label className="grid gap-1">Nombres <input className="rounded border p-2" name="firstName" defaultValue={firstName} autoComplete="given-name" maxLength={100} required /></label>
        <label className="grid gap-1">Apellidos <input className="rounded border p-2" name="lastName" defaultValue={lastName} autoComplete="family-name" maxLength={100} required /></label>
        <label className="grid gap-1">Fecha de nacimiento (privada) <input className="rounded border p-2" name="birthDate" type="date" autoComplete="bday" required /></label>
        <label className="grid gap-1">Facultad <select className="rounded border p-2" name="faculty" defaultValue="" required>
          <option value="" disabled>Elige una opción</option>
          {faculties.data.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </select></label>
        <details><summary>Términos de uso ({terms.version})</summary><p>{terms.body}</p></details>
        <label><input type="checkbox" name="terms" value={terms.version} required /> Acepto los términos de uso.</label>
        <details><summary>Política de privacidad ({privacy.version})</summary><p>{privacy.body}</p></details>
        <label><input type="checkbox" name="privacy" value={privacy.version} required /> Declaro haber leído la política de privacidad.</label>
        <button className="rounded border p-2 font-semibold" type="submit">Completar registro</button>
      </form>}
    <form action={signOut}><button className="underline" type="submit">Cerrar sesión</button></form>
  </main>
}
