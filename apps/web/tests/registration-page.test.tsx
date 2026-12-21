import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { getAccessView, getClaims, readRegistrationPrefill, redirect } = vi.hoisted(() => ({
  getAccessView: vi.fn(), getClaims: vi.fn(), readRegistrationPrefill: vi.fn(), redirect: vi.fn(),
}))
vi.mock('next/navigation', () => ({ redirect }))
vi.mock('@/lib/access/server', () => ({ getAccessView }))
vi.mock('@/lib/access/policy', () => ({ getAccessRedirect: () => '/inicio' }))
vi.mock('@/lib/auth/registration-prefill', () => ({ readRegistrationPrefill }))
vi.mock('@/app/acceso/actions', () => ({ signOut: vi.fn() }))
vi.mock('@/app/registro/actions', () => ({ completeRegistration: vi.fn() }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({
  auth: { getUser: async () => ({ data: { user: { id: 'user', email: 'test@unmsm.edu.pe' } } }), getClaims },
  rpc: async () => ({ data: [{ kind: 'terms', version: '1', body: 'terms' }, { kind: 'privacy', version: '1', body: 'privacy' }] }),
  from: () => ({ select: () => ({ order: () => ({ returns: async () => ({ data: [{ id: 'none', name: 'Sin facultad asociada' }] }) }) }) }),
}) }))

import RegistrationPage from '@/app/registro/page'

beforeEach(() => {
  vi.clearAllMocks()
  getAccessView.mockResolvedValue({ ok: true, access: { kind: 'registration_required' } })
  getClaims.mockResolvedValue({ data: { claims: { sub: 'user', session_id: 'session', amr: [{ method: 'oauth' }] } }, error: null })
  readRegistrationPrefill.mockImplementation(async (id?: string) => id === 'session'
    ? { firstName: 'Ana María', lastName: 'Pérez López' } : { firstName: '', lastName: '' })
  redirect.mockImplementation((path: string) => { throw new Error(`redirect:${path}`) })
})
afterEach(cleanup)

describe('registration page prefill', () => {
  it('prefills editable fields for the verified OAuth session', async () => {
    render(await RegistrationPage({ searchParams: Promise.resolve({}) }))
    const firstName = screen.getByLabelText('Nombres') as HTMLInputElement
    const lastName = screen.getByLabelText('Apellidos') as HTMLInputElement
    expect(firstName.value).toBe('Ana María')
    expect(lastName.value).toBe('Pérez López')
    fireEvent.change(firstName, { target: { value: 'Ana' } })
    fireEvent.change(lastName, { target: { value: 'Pérez' } })
    expect(firstName.value).toBe('Ana')
    expect(lastName.value).toBe('Pérez')
  })

  it('does not prefill an OTP session', async () => {
    getClaims.mockResolvedValue({ data: { claims: { sub: 'user', session_id: 'session', amr: [{ method: 'otp' }] } }, error: null })
    render(await RegistrationPage({ searchParams: Promise.resolve({}) }))
    expect((screen.getByLabelText('Nombres') as HTMLInputElement).value).toBe('')
    expect((screen.getByLabelText('Apellidos') as HTMLInputElement).value).toBe('')
    expect(readRegistrationPrefill).toHaveBeenCalledWith(undefined)
  })

  it('redirects completed accounts before reading prefill data', async () => {
    getAccessView.mockResolvedValue({ ok: true, access: { kind: 'marketplace' } })
    await expect(RegistrationPage({ searchParams: Promise.resolve({}) })).rejects.toThrow('redirect:/inicio')
    expect(readRegistrationPrefill).not.toHaveBeenCalled()
  })
})
