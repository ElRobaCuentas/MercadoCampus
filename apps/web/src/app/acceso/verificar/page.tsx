import { redirect } from 'next/navigation'
import { readPendingEmail } from '@/lib/auth/flow'
import { changeEmail, resendCode, verifyCode } from '../actions'

const messages = {
  codigo: 'El código es incorrecto o ha vencido. Compruébalo o solicita uno nuevo.',
  espera: 'Espera antes de reenviar el código o volver a intentarlo.',
  envio: 'No pudimos enviar el código. Reintenta el envío o cambia el correo.',
  indisponible: 'No pudimos verificar el código. Inténtalo de nuevo más tarde.',
  enviado: 'Enviamos un nuevo código. Revisa tu correo institucional.',
} as const

export default async function VerifyPage({ searchParams }: { searchParams: Promise<{ estado?: string | string[] }> }) {
  const email = await readPendingEmail()
  if (!email) redirect('/acceso')
  const { estado } = await searchParams
  const message = typeof estado === 'string' && Object.hasOwn(messages, estado)
    ? messages[estado as keyof typeof messages] : null

  return (
    <main className="mx-auto grid min-h-screen max-w-md content-center gap-6 px-6 py-10">
      <header className="space-y-2">
        <h1 className="text-3xl font-bold">Verifica tu correo</h1>
        <p>Introduce el código enviado a <strong className="break-all">{email}</strong>.</p>
      </header>
      {message && <p role={estado === 'enviado' ? 'status' : 'alert'}>{message}</p>}
      <form action={verifyCode} className="grid gap-2">
        <label htmlFor="code">Código de verificación</label>
        <input className="rounded border px-3 py-2" id="code" name="code" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required />
        <button className="rounded border px-4 py-2 font-semibold" type="submit">Verificar código</button>
      </form>
      <div className="flex flex-wrap gap-4">
        <form action={resendCode}><button className="underline" type="submit">Reenviar código</button></form>
        <form action={changeEmail}><button className="underline" type="submit">Cambiar correo</button></form>
      </div>
    </main>
  )
}
