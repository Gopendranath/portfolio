import { isIP } from 'node:net'

export interface ProxyAddress {
  readonly sourceIp: string
  readonly sourcePort: number
  readonly destinationIp: string
  readonly destinationPort: number
  readonly family: 'IPv4' | 'IPv6'
}

const TCP4 = 'TCP4'
const TCP6 = 'TCP6'

function parsePort(value: string | undefined): number | null {
  if (value === undefined || !/^\d{1,5}$/.test(value)) {
    return null
  }
  const port = Number(value)
  return port >= 0 && port <= 65_535 ? port : null
}

export function parseProxyV1(line: string): ProxyAddress | null {
  const normalized = line.endsWith('\r\n') ? line.slice(0, -2) : line.replace(/\r?\n$/, '')
  const parts = normalized.split(' ')
  if (parts.length !== 6 || parts[0] !== 'PROXY') {
    return null
  }

  const protocol = parts[1]
  if (protocol !== TCP4 && protocol !== TCP6) {
    return null
  }

  const sourceIp = parts[2]
  const destinationIp = parts[3]
  const sourcePort = parsePort(parts[4])
  const destinationPort = parsePort(parts[5])
  const family = protocol === TCP4 ? 4 : 6

  if (sourceIp === undefined || destinationIp === undefined) {
    return null
  }
  if (sourcePort === null || destinationPort === null) {
    return null
  }
  if (isIP(sourceIp) !== family || isIP(destinationIp) !== family) {
    return null
  }

  return {
    sourceIp,
    sourcePort,
    destinationIp,
    destinationPort,
    family: protocol === TCP4 ? 'IPv4' : 'IPv6',
  }
}
