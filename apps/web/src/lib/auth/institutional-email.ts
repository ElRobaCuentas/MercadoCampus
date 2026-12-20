export const institutionalDomain = 'unmsm.edu.pe'

const institutionalAddress = /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@unmsm\.edu\.pe$/

export function normalizeInstitutionalEmail(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const email = value.trim().toLowerCase()
  return institutionalAddress.test(email) && email.indexOf('@') <= 64 ? email : null
}
