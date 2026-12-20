import { afterEach, describe, expect, it, vi } from 'vitest'
import { getAppOrigin } from '@/lib/auth/flow'

afterEach(() => vi.unstubAllEnvs())

describe('getAppOrigin', () => {
  it('uses loopback outside production when APP_ORIGIN is empty', () => {
    vi.stubEnv('APP_ORIGIN', '')
    expect(getAppOrigin()).toBe('http://127.0.0.1:3000')
  })

  it('requires APP_ORIGIN in production', () => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('APP_ORIGIN', '')
    expect(() => getAppOrigin()).toThrow('APP_ORIGIN')
  })

  it.each(['https://market.example.edu', 'http://127.0.0.1:3000'])('accepts %s', (value) => {
    vi.stubEnv('APP_ORIGIN', value)
    expect(getAppOrigin()).toBe(value)
  })

  it.each(['http://market.example.edu', 'https://market.example.edu/app', 'ftp://market.example.edu'])(
    'rejects %s',
    (value) => {
      vi.stubEnv('APP_ORIGIN', value)
      expect(() => getAppOrigin()).toThrow()
    },
  )
})
