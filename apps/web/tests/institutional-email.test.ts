import { describe, expect, it } from 'vitest'
import { normalizeInstitutionalEmail } from '@/lib/auth/institutional-email'

describe('institutional email normalization', () => {
  it.each([
    [' Usuario.Prueba@UNMSM.EDU.PE ', 'usuario.prueba@unmsm.edu.pe'],
    [`${'a'.repeat(64)}@unmsm.edu.pe`, `${'a'.repeat(64)}@unmsm.edu.pe`],
    ['a..b@unmsm.edu.pe', null],
    [`.a@unmsm.edu.pe`, null],
    [`${'a'.repeat(65)}@unmsm.edu.pe`, null],
    ['test@unmsm.edu.pe.extra', null],
    ['K@unmsm.edu.pe', null],
    ['\tuser@unmsm.edu.pe', null],
    ['user@unmsm.edu.pe\t', null],
    ['us\ter@unmsm.edu.pe', null],
    ['\nuser@unmsm.edu.pe', null],
    ['user@unmsm.edu.pe\n', null],
    ['us\ner@unmsm.edu.pe', null],
    ['\r\nuser@unmsm.edu.pe', null],
    ['user@unmsm.edu.pe\r\n', null],
    ['user@unmsm.edu.pe \n', null],
    ['\u00a0user@unmsm.edu.pe', null],
    ['user@unmsm.edu.pe\u00a0', null],
    ['us\u00a0er@unmsm.edu.pe', null],
    ['us er@unmsm.edu.pe', null],
  ])('normalizes or rejects %s', (input, expected) => {
    expect(normalizeInstitutionalEmail(input)).toBe(expected)
  })
})
