import { render, screen, cleanup } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const { getAccessView, redirect } = vi.hoisted(() => ({ getAccessView: vi.fn(), redirect: vi.fn() }))
vi.mock('next/navigation', () => ({ redirect }))
vi.mock('@/lib/access/server', () => ({ getAccessView }))
vi.mock('@/app/acceso/actions', () => ({ requestCode: vi.fn(), signOut: vi.fn(), startGoogle: vi.fn() }))

import AccessPage from '@/app/acceso/page'

afterEach(() => { cleanup(); vi.resetAllMocks() })

describe('institutional reverification choices', () => {
  it('offers Google and OTP when verification has expired', async () => {
    getAccessView.mockResolvedValue({ ok: true, access: { kind: 'institutional_reverification_required', entry: '/acceso' } })
    render(await AccessPage({ searchParams: Promise.resolve({}) }))
    expect(screen.getByRole('button', { name: 'Continuar con Google' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Enviar código a mi correo institucional' })).toBeTruthy()
    expect(screen.getByRole('status').textContent).toContain('Google o un código')
  })

  it('redirects suspended accounts to the suspension notice', async () => {
    getAccessView.mockResolvedValue({ ok: true, access: { kind: 'suspended', entry: '/cuenta/suspendida' } })
    redirect.mockImplementation((path: string) => { throw new Error(`redirect:${path}`) })
    await expect(AccessPage({ searchParams: Promise.resolve({}) })).rejects.toThrow('redirect:/cuenta/suspendida')
  })
})
