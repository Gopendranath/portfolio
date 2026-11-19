import { describe, expect, it } from 'vitest'
import { sanitizeUsername } from '../text.ts'

describe('sanitizeUsername', () => {
  it('strips ANSI and control characters', () => {
    expect(sanitizeUsername('\u001b[31mroot\u001b[0m\u0007')).toBe('root')
  })

  it('trims and caps at 32 characters', () => {
    expect(sanitizeUsername('  ' + 'a'.repeat(40) + '  ')).toBe('a'.repeat(32))
  })

  it('falls back to guest', () => {
    expect(sanitizeUsername('\u0000\u0007  ')).toBe('guest')
  })
})
