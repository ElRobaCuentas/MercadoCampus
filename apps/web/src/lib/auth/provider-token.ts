// Retira los tokens del proveedor antes de que el SDK persista la sesión en cookies.
export async function stripProviderTokens(
  response: Response,
  onProviderToken: (token: string) => void,
): Promise<Response> {
  if (!response.ok) return response
  const payload: unknown = await response.clone().json().catch(() => null)
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return response
  const record = payload as Record<string, unknown>
  if (typeof record.provider_token === 'string' && record.provider_token.length > 0) {
    onProviderToken(record.provider_token)
  }
  delete record.provider_token
  delete record.provider_refresh_token
  return new Response(JSON.stringify(record), {
    status: response.status,
    statusText: response.statusText,
    headers: { 'Content-Type': 'application/json' },
  })
}
