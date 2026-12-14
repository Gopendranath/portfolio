import { describe, expect, it } from 'vitest'
import { parseProxyV1 } from '../proxy-protocol.ts'

describe('parseProxyV1', () => {
  it('parses TCP4 and TCP6 lines', () => {
    expect(parseProxyV1('PROXY TCP4 192.0.2.10 198.51.100.5 4242 22\r\n')).toEqual({
      sourceIp: '192.0.2.10',
      sourcePort: 4242,
      destinationIp: '198.51.100.5',
      destinationPort: 22,
      family: 'IPv4',
    })
    expect(parseProxyV1('PROXY TCP6 2001:db8::1 2001:db8::2 4242 22\r\n')?.family).toBe('IPv6')
  })

  it('rejects UNKNOWN, malformed, and mismatched families', () => {
    expect(parseProxyV1('PROXY UNKNOWN\r\n')).toBeNull()
    expect(parseProxyV1('SSH-2.0-OpenSSH_9.9\r\n')).toBeNull()
    expect(parseProxyV1('PROXY TCP4 2001:db8::1 198.51.100.5 4242 22\r\n')).toBeNull()
    expect(parseProxyV1('PROXY TCP4 192.0.2.10 198.51.100.5 99999 22\r\n')).toBeNull()
  })
})
