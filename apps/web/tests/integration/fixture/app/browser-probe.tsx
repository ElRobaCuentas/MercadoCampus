'use client'

import { useState } from 'react'
import { createClient } from '../../../../src/lib/supabase/client'

export function BrowserProbe() {
  const [status, setStatus] = useState('Pendiente')

  async function probe() {
    const client = createClient()
    const { data, error } = await client.storage.listBuckets()
    setStatus(!error && Array.isArray(data) ? 'Navegador conectado' : 'Error de navegador')
  }

  return (
    <>
      <button type="button" onClick={probe}>Comprobar navegador</button>
      <p role="status">{status}</p>
    </>
  )
}
