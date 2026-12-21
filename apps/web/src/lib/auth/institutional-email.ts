export const institutionalDomain = 'unmsm.edu.pe'

const institutionalAddress = /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@unmsm\.edu\.pe$/

export function normalizeInstitutionalEmail(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.replace(/^ +| +$/g, '')
  if (/[^\x21-\x7e]/.test(trimmed)) return null
  const email = trimmed.toLowerCase()
  return institutionalAddress.test(email) && email.indexOf('@') <= 64 ? email : null
}
