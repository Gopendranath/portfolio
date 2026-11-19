import { describe, expect, it } from 'vitest'
import { loadConfig } from '../config.ts'

describe('loadConfig', () => {
  it('uses the documented defaults', () => {
    expect(loadConfig({})).toMatchObject({
      sshPort: 2222,
      sshHost: '0.0.0.0',
      proxyProtocol: 'off',
      maxSessions: 16,
      maxSessionsPerIp: 3,
      authTimeoutMs: 30_000,
      idleTimeoutMs: 300_000,
      sessionTimeoutMs: 1_200_000,
      rateLimitMax: 10,
      rateLimitWindowMs: 60_000,
      healthPort: 8080,
      hostKeyPath: './host.key',
    })
  })

  it('parses overrides', () => {
    const config = loadConfig({
      SSH_PORT: '2200',
      PROXY_PROTOCOL: 'required',
      MAX_SESSIONS: '4',
      SSH_HOST_KEY_B64: 'abc',
    })
    expect(config.sshPort).toBe(2200)
    expect(config.proxyProtocol).toBe('required')
    expect(config.maxSessions).toBe(4)
    expect(config.hostKeyBase64).toBe('abc')
  })

  it('rejects an unknown proxy mode', () => {
    expect(() => loadConfig({ PROXY_PROTOCOL: 'yes' })).toThrow(/PROXY_PROTOCOL/)
  })

  it('rejects non-positive integers', () => {
    expect(() => loadConfig({ MAX_SESSIONS: '0' })).toThrow(/MAX_SESSIONS/)
    expect(() => loadConfig({ SSH_PORT: 'abc' })).toThrow(/SSH_PORT/)
  })
})
