import { describe, expect, it } from 'vitest'
import { formatIstTime } from '../time.ts'

describe('formatIstTime', () => {
  it('formats in Asia/Kolkata', () => {
    expect(formatIstTime(new Date('2026-11-19T00:05:00Z'))).toBe('05:35 IST · 19 Nov 2026')
  })
})
