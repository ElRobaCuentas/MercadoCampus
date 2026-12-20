import { createClient } from '../../../../src/lib/supabase/server'
import Home from '../../../../src/app/page'
import { BrowserProbe } from './browser-probe'

export default async function Page() {
  const client = await createClient()
  const { data, error } = await client.storage.listBuckets()

  return (
    <>
      <Home />
      <p data-testid="server-status">{!error && Array.isArray(data) ? 'Servidor conectado' : 'Error de servidor'}</p>
      <BrowserProbe />
    </>
  )
}
