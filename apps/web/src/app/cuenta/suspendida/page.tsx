import { notFound } from 'next/navigation'
import { authorizeAccess } from '@/lib/access/server'
import { signOut } from '../../acceso/actions'

export default async function SuspendedAccountPage() {
  const decision = await authorizeAccess('suspension_notice')
  if (!decision.ok) {
    if (decision.status === 503) {
      return <main><p>No pudimos comprobar el estado de tu cuenta. Inténtalo de nuevo más tarde.</p></main>
    }
    notFound()
  }

  return (
    <main className="mx-auto grid min-h-screen max-w-2xl content-center gap-4 px-6">
      <h1 className="text-3xl font-bold">Tu cuenta está suspendida</h1>
      <p>No puedes acceder al marketplace mientras la suspensión siga vigente.</p>
      <form action={signOut}><button className="underline" type="submit">Cerrar sesión</button></form>
    </main>
  )
}
