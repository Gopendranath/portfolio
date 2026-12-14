import { describe, expect, it } from 'vitest'
import { RateLimiter } from '../rate-limit.ts'

describe('RateLimiter', () => {
  it('allows a burst, refuses the next, and refills', () => {
    let now = 0
    const limiter = new RateLimiter({ max: 2, windowMs: 60_000, now: () => now })

    expect(limiter.allow('1.2.3.4')).toBe(true)
    expect(limiter.allow('1.2.3.4')).toBe(true)
    expect(limiter.allow('1.2.3.4')).toBe(false)

    now = 30_000
    expect(limiter.allow('1.2.3.4')).toBe(true)

    now = 60_000
    expect(limiter.allow('1.2.3.4')).toBe(true)
    expect(limiter.allow('5.6.7.8')).toBe(true)
  })
})
