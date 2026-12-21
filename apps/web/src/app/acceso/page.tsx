import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getAccessView } from '@/lib/access/server'
import { getAccessRedirect } from '@/lib/access/policy'
import { requestCode, signOut, startGoogle } from './actions'

const messages = {
  dominio: 'Usa exclusivamente una cuenta @unmsm.edu.pe.',
  google: 'No pudimos iniciar sesión con Google. Inténtalo nuevamente o usa tu correo institucional.',
  'cuenta-distinta': 'La cuenta de Google no coincide con la cuenta que estabas verificando. Inténtalo de nuevo con la cuenta correcta.',
  'google-no-completado': 'No se completó el acceso con Google. Usa una cuenta institucional o solicita un código.',
  envio: 'No pudimos enviar el código. Reintenta el envío o comprueba el correo.',
  espera: 'Espera antes de solicitar otro código.',
  indisponible: 'No pudimos comprobar el acceso. Inténtalo de nuevo más tarde.',
  salida: 'No pudimos cerrar la sesión. Inténtalo nuevamente.',
} as const

const accessMessages = {
  registration_required: 'Tu identidad institucional está verificada. Completa tu registro.',
  institutional_reverification_required: 'Confirma de nuevo tu identidad institucional con Google o un código para continuar.',
  institutional_access_unavailable: 'No pudimos comprobar tu acceso institucional. Intenta con Google institucional o con un código por correo.',
  deactivated: 'Tu cuenta está desactivada. La reactivación aún no está disponible.',
  marketplace: 'Tu sesión está activa. El inicio del marketplace aún no está disponible.',
} as const

export default async function AccessPage({ searchParams }: { searchParams: Promise<{ estado?: string | string[] }> }) {
  const { estado } = await searchParams
  const message = typeof estado === 'string' && Object.hasOwn(messages, estado)
    ? messages[estado as keyof typeof messages] : null
  const view = await getAccessView()
  const destination = view.ok ? getAccessRedirect(view.access, '/acceso') : null
  if (destination) redirect(destination)
  const kind = view.ok ? view.access.kind : null
  const accessMessage = kind && kind !== 'anonymous' && kind !== 'suspended' ? accessMessages[kind] : null

  return (
    <main className="mx-auto grid min-h-screen max-w-md content-center gap-6 px-6 py-10">
      <header className="space-y-2">
        <h1 className="text-3xl font-bold">Acceso a MercadoCampus</h1>
        <p>Utiliza tu correo institucional de la UNMSM.</p>
      </header>
      {(message || !view.ok) && <p role="alert">{message ?? messages.indisponible}</p>}
      {accessMessage && <p role="status">{accessMessage}</p>}
      <form action={startGoogle}>
        <button className="w-full rounded border px-4 py-2 font-semibold" type="submit">Continuar con Google</button>
      </form>
      {kind === 'institutional_reverification_required' ? <form action={requestCode}>
        <button className="rounded border px-4 py-2" type="submit">Enviar código a mi correo institucional</button>
      </form> : <form action={requestCode} className="grid gap-2">
        <label htmlFor="email">Correo institucional</label>
        <input className="rounded border px-3 py-2" id="email" name="email" type="email" autoComplete="email" placeholder="nombre@unmsm.edu.pe" required />
        <button className="rounded border px-4 py-2 font-semibold" type="submit">Enviar código</button>
      </form>}
      {kind !== 'anonymous' && <form action={signOut}><button className="underline" type="submit">Cerrar sesión</button></form>}
      <Link className="underline" href="/">Volver a la página principal</Link>
    </main>
  )
}
