import { describe, expect, it } from 'vitest'

import { registrationSchema, sponsorCodeError } from '../src/lib/member-schema.ts'

const valid = {
  firstName: 'Alex',
  lastName: 'Exemple',
  birthDate: '1995-02-14',
  country: 'Sénégal',
  city: 'Dakar',
  phone: '+221 77 123 45 67',
  email: 'alex@example.test',
  password: 'mot-de-passe-valide',
  acceptedTerms: true,
  termsVersion: 'cgu-1',
  privacyVersion: 'privacy-1',
}

describe('Registration validation', () => {
  it('enforces the actual password character and byte limits', () => {
    expect(registrationSchema.safeParse({ ...valid, password: 'a'.repeat(11) }).success).toBe(false)
    expect(registrationSchema.safeParse({ ...valid, password: 'a'.repeat(12) }).success).toBe(true)
    expect(registrationSchema.safeParse({ ...valid, password: '🔑'.repeat(6) }).success).toBe(false)
    expect(registrationSchema.safeParse({ ...valid, password: '🔑'.repeat(12) }).success).toBe(true)
    expect(registrationSchema.safeParse({ ...valid, password: 'é'.repeat(36) }).success).toBe(true)
    expect(registrationSchema.safeParse({ ...valid, password: 'é'.repeat(37) }).success).toBe(false)
  })

  it('validates and normalizes the optional sponsor code', () => {
    expect(sponsorCodeError('')).toBe('')
    expect(sponsorCodeError('  hum-1234567890abcdef1234567890abcdef ')).toBe('')
    expect(sponsorCodeError('HUM-123')).toBe('Le code de parrainage est invalide.')
    expect(sponsorCodeError('HUM-GGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG')).toBe('Le code de parrainage est invalide.')
    expect(registrationSchema.safeParse({ ...valid, sponsorCode: 'hum-1234567890abcdef1234567890abcdef' }))
      .toMatchObject({ success: true, data: { sponsorCode: 'HUM-1234567890ABCDEF1234567890ABCDEF' } })
    expect(registrationSchema.safeParse({ ...valid, sponsorCode: 'HUM-123' }).success).toBe(false)
    expect(registrationSchema.safeParse({ ...valid, sponsorCode: null }))
      .toMatchObject({ success: true, data: { sponsorCode: null } })
  })

  it('rejects invalid dates, phone numbers and unexpected fields', () => {
    expect(registrationSchema.safeParse({ ...valid, birthDate: '2023-02-29' }).success).toBe(false)
    expect(registrationSchema.safeParse({ ...valid, phone: '123' }).success).toBe(false)
    expect(registrationSchema.safeParse({ ...valid, status: 'acceptee' }).success).toBe(false)
  })
})
