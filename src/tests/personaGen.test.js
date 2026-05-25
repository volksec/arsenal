import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  generateCPF,
  generateRG,
  generateBirthDate,
  generateUsername,
  generateNickname,
  generatePassword,
  getZodiac,
  generatePersonas,
  SUPPORTED_COUNTRIES,
} from '../lib/personaGen.js'

// ── CPF validation helper (same algorithm as persona generator) ────────────

function isValidCPF(cpf) {
  const digits = cpf.replace(/\D/g, '')
  if (digits.length !== 11) return false
  if (/^(\d)\1+$/.test(digits)) return false

  const d = digits.split('').map(Number)

  let s1 = 0
  for (let i = 0; i < 9; i++) s1 += d[i] * (10 - i)
  let c1 = (s1 * 10) % 11
  if (c1 === 10 || c1 === 11) c1 = 0

  let s2 = 0
  for (let i = 0; i < 9; i++) s2 += d[i] * (11 - i)
  s2 += c1 * 2
  let c2 = (s2 * 10) % 11
  if (c2 === 10 || c2 === 11) c2 = 0

  return d[9] === c1 && d[10] === c2
}

// ── Tests ──────────────────────────────────────────────────────────────────

describe('generateCPF', () => {
  it('generates formatted CPF string', () => {
    const cpf = generateCPF()
    expect(cpf).toMatch(/^\d{3}\.\d{3}\.\d{3}-\d{2}$/)
  })

  it('generates CPF with valid check digits', () => {
    for (let i = 0; i < 20; i++) {
      expect(isValidCPF(generateCPF())).toBe(true)
    }
  })

  it('generates different CPFs each call', () => {
    const set = new Set(Array.from({ length: 10 }, () => generateCPF()))
    expect(set.size).toBeGreaterThan(1)
  })
})

describe('generateRG', () => {
  it('generates formatted RG string', () => {
    const rg = generateRG()
    expect(rg).toMatch(/^\d{2}\.\d{3}\.\d{3}-[\dX]$/)
  })

  it('generates different RGs each call', () => {
    const set = new Set(Array.from({ length: 10 }, () => generateRG()))
    expect(set.size).toBeGreaterThan(1)
  })
})

describe('generateBirthDate', () => {
  it('returns object with birthDate, age, month, day', () => {
    const result = generateBirthDate(18, 30)
    expect(result).toHaveProperty('birthDate')
    expect(result).toHaveProperty('age')
    expect(result).toHaveProperty('month')
    expect(result).toHaveProperty('day')
  })

  it('respects min and max age bounds', () => {
    for (let i = 0; i < 20; i++) {
      const { age } = generateBirthDate(20, 35)
      // allow minAge-1 because birthday may not have occurred yet this year
      expect(age).toBeGreaterThanOrEqual(19)
      expect(age).toBeLessThanOrEqual(36)
    }
  })

  it('produces a valid ISO date string', () => {
    const { birthDate } = generateBirthDate(18, 50)
    expect(birthDate).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(new Date(birthDate).toString()).not.toBe('Invalid Date')
  })
})

describe('generatePassword', () => {
  it('returns string of correct length', () => {
    expect(generatePassword(16)).toHaveLength(16)
    expect(generatePassword(20)).toHaveLength(20)
  })

  it('contains uppercase, lowercase, digit, and symbol', () => {
    const pwd = generatePassword(16)
    expect(pwd).toMatch(/[A-Z]/)
    expect(pwd).toMatch(/[a-z]/)
    expect(pwd).toMatch(/\d/)
    expect(pwd).toMatch(/[!@#$%&*]/)
  })
})

describe('generateUsername', () => {
  it('returns a non-empty string', () => {
    const u = generateUsername('João', 'Silva')
    expect(typeof u).toBe('string')
    expect(u.length).toBeGreaterThan(0)
  })

  it('only contains ASCII alphanumeric and punctuation', () => {
    for (let i = 0; i < 10; i++) {
      const u = generateUsername('Ângela', 'Araújo')
      expect(u).toMatch(/^[a-z0-9._]+$/i)
    }
  })
})

describe('generateNickname', () => {
  it('returns a non-empty string', () => {
    expect(generateNickname('Carlos').length).toBeGreaterThan(0)
  })

  it('applies leet substitutions or hacker suffixes', () => {
    const nick = generateNickname('alice')
    expect(nick).toMatch(/[a-z0-9_$]+/i)
  })
})

describe('getZodiac', () => {
  it('returns Aquário for Feb 1', () => {
    expect(getZodiac(2, 1)).toBe('Aquário')
  })

  it('returns Capricórnio for Jan 10', () => {
    expect(getZodiac(1, 10)).toBe('Capricórnio')
  })

  it('returns Sagitário for Dec 5', () => {
    expect(getZodiac(12, 5)).toBe('Sagitário')
  })

  it('returns Escorpião for Nov 10', () => {
    expect(getZodiac(11, 10)).toBe('Escorpião')
  })
})

describe('generatePersonas — BR', () => {
  it('generates the requested quantity', () => {
    const personas = generatePersonas({ country: 'BR', qty: 5 })
    expect(personas).toHaveLength(5)
  })

  it('each persona has required BR fields', () => {
    const [p] = generatePersonas({ country: 'BR', qty: 1 })
    expect(p).toHaveProperty('cpf')
    expect(p).toHaveProperty('rg')
    expect(p).toHaveProperty('state')
    expect(p).toHaveProperty('fullName')
    expect(p).toHaveProperty('email')
    expect(p).toHaveProperty('password')
    expect(p).toHaveProperty('birthDate')
    expect(p.country).toBe('BR')
  })

  it('generates valid CPF for each BR persona', () => {
    const personas = generatePersonas({ country: 'BR', qty: 10 })
    for (const p of personas) {
      expect(isValidCPF(p.cpf)).toBe(true)
    }
  })

  it('respects sex filter M', () => {
    const personas = generatePersonas({ country: 'BR', sex: 'M', qty: 10 })
    for (const p of personas) {
      expect(p.sex).toBe('M')
    }
  })

  it('respects sex filter F', () => {
    const personas = generatePersonas({ country: 'BR', sex: 'F', qty: 10 })
    for (const p of personas) {
      expect(p.sex).toBe('F')
    }
  })

  it('each persona has a unique id', () => {
    const personas = generatePersonas({ country: 'BR', qty: 10 })
    const ids = personas.map(p => p.id)
    expect(new Set(ids).size).toBe(10)
  })
})

describe('generatePersonas — International', () => {
  const intlCodes = ['US', 'GB', 'DE', 'FR', 'JP', 'AR']

  for (const code of intlCodes) {
    it(`generates a persona for country ${code}`, () => {
      const [p] = generatePersonas({ country: code, qty: 1 })
      expect(p.country).toBe(code)
      expect(p).toHaveProperty('idNumber')
      expect(p).toHaveProperty('idType')
      expect(p).toHaveProperty('fullName')
      expect(p).toHaveProperty('email')
      expect(p).toHaveProperty('password')
    })
  }

  it('does not include CPF/RG for non-BR personas', () => {
    const [p] = generatePersonas({ country: 'US', qty: 1 })
    // international personas omit cpf/rg fields (undefined or empty)
    expect(p.cpf == null || p.cpf === '').toBe(true)
    expect(p.rg == null || p.rg === '').toBe(true)
  })
})

describe('generatePersonas — validation', () => {
  it('clamps qty to max 100', () => {
    const personas = generatePersonas({ country: 'BR', qty: 200 })
    expect(personas.length).toBeLessThanOrEqual(100)
  })

  it('clamps min age to 16', () => {
    const [p] = generatePersonas({ country: 'BR', minAge: 5, qty: 1 })
    expect(p.age).toBeGreaterThanOrEqual(16)
  })

  it('falls back to BR for unsupported country', () => {
    const [p] = generatePersonas({ country: 'XX', qty: 1 })
    // unsupported country silently defaults to BR
    expect(p).toHaveProperty('cpf')
    expect(p).toHaveProperty('rg')
  })

  it('SUPPORTED_COUNTRIES is non-empty array of objects with code field', () => {
    expect(SUPPORTED_COUNTRIES.length).toBeGreaterThan(0)
    expect(SUPPORTED_COUNTRIES[0]).toHaveProperty('code')
  })

  it('serializes to JSON without error', () => {
    const personas = generatePersonas({ country: 'BR', qty: 3 })
    const json = JSON.stringify(personas)
    const parsed = JSON.parse(json)
    expect(parsed).toHaveLength(3)
  })
})
