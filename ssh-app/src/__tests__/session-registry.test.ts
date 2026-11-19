import { describe, expect, it } from 'vitest'
import { SessionRegistry } from '../session-registry.ts'

describe('SessionRegistry', () => {
  it('enforces global and per-IP caps and releases slots', () => {
    const registry = new SessionRegistry({ maxSessions: 3, maxSessionsPerIp: 2 })

    const a = registry.acquire('10.0.0.1')
    const b = registry.acquire('10.0.0.1')
    expect(a.ok && b.ok).toBe(true)
    expect(registry.acquire('10.0.0.1')).toEqual({ ok: false, reason: 'per-ip' })

    const c = registry.acquire('10.0.0.2')
    expect(c.ok).toBe(true)
    expect(registry.acquire('10.0.0.3')).toEqual({ ok: false, reason: 'global' })

    if (a.ok) registry.release(a.id)
    expect(registry.getCountForIp('10.0.0.1')).toBe(1)
    expect(registry.acquire('10.0.0.3').ok).toBe(true)
  })
})
