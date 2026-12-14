import { createServer, type Server, type Socket } from 'node:net'
import type { ProxyMode } from './config.ts'
import type { Logger } from './log.ts'
import { type ProxyAddress, parseProxyV1 } from './proxy-protocol.ts'

const MAX_PROXY_HEADER_BYTES = 108
const PROXY_PREFIX = 'PROXY '
const DEFAULT_HEADER_TIMEOUT_MS = 10_000
const DEFAULT_MAX_CONNECTIONS = 64

export interface TcpFrontEndOptions {
  readonly host: string
  readonly port: number
  readonly proxyMode: ProxyMode
  readonly onSocket: (socket: Socket) => void
  readonly logger?: Pick<Logger, 'info' | 'error'>
  readonly headerTimeoutMs?: number
  readonly maxConnections?: number
}

export interface TcpFrontEnd {
  readonly server: Server
  listen(): Promise<{ host: string; port: number }>
  close(): Promise<void>
}

export function createTcpFrontEnd(options: TcpFrontEndOptions): TcpFrontEnd {
  let listening = false

  const handleSocket = (socket: Socket): void => {
    if (options.proxyMode === 'off') {
      options.onSocket(socket)
      return
    }

    socket.pause()
    let buffer = Buffer.alloc(0)
    let settled = false

    const cleanup = (): void => {
      socket.off('data', onData)
      socket.off('timeout', onTimeout)
      socket.setTimeout(0)
    }

    const reject = (reason: string): void => {
      if (settled) {
        return
      }
      settled = true
      cleanup()
      options.logger?.error('proxy_header_rejected', { reason })
      socket.destroy()
    }

    const inject = (address: ProxyAddress | null, remaining: Buffer): void => {
      if (settled) {
        return
      }
      settled = true
      cleanup()
      socket.pause()

      if (address !== null) {
        Object.defineProperty(socket, 'remoteAddress', {
          configurable: true,
          value: address.sourceIp,
        })
        Object.defineProperty(socket, 'remotePort', {
          configurable: true,
          value: address.sourcePort,
        })
        Object.defineProperty(socket, 'remoteFamily', {
          configurable: true,
          value: address.family,
        })
      }

      if (remaining.length > 0) {
        socket.unshift(remaining)
      }

      try {
        options.onSocket(socket)
      } catch {
        socket.destroy()
      }
    }

    const decide = (): void => {
      if (settled) {
        return
      }

      if (buffer.length >= PROXY_PREFIX.length) {
        const prefix = buffer.subarray(0, PROXY_PREFIX.length).toString('latin1')
        if (prefix !== PROXY_PREFIX) {
          if (options.proxyMode === 'required') {
            reject('missing')
            return
          }
          inject(null, buffer)
          return
        }
      } else {
        return
      }

      const lineEnd = buffer.indexOf('\r\n')
      if (lineEnd === -1) {
        if (buffer.length > MAX_PROXY_HEADER_BYTES) {
          reject('oversized')
        }
        return
      }

      const line = buffer.subarray(0, lineEnd + 2).toString('latin1')
      const address = parseProxyV1(line)
      if (address === null) {
        reject('malformed')
        return
      }

      inject(address, buffer.subarray(lineEnd + 2))
    }

    const onData = (chunk: Buffer): void => {
      buffer = Buffer.concat([buffer, chunk])
      if (buffer.length > MAX_PROXY_HEADER_BYTES && buffer.indexOf('\r\n') === -1) {
        reject('oversized')
        return
      }
      decide()
    }

    function onTimeout(): void {
      reject('header-timeout')
    }

    socket.setTimeout(options.headerTimeoutMs ?? DEFAULT_HEADER_TIMEOUT_MS)
    socket.once('timeout', onTimeout)
    socket.on('data', onData)
    socket.resume()
  }

  const server = createServer(handleSocket)
  server.maxConnections = options.maxConnections ?? DEFAULT_MAX_CONNECTIONS

  return {
    server,
    async listen() {
      await new Promise<void>((resolve, reject) => {
        const onError = (error: Error): void => {
          server.off('listening', onListening)
          reject(error)
        }
        const onListening = (): void => {
          server.off('error', onError)
          resolve()
        }
        server.once('error', onError)
        server.once('listening', onListening)
        server.listen(options.port, options.host)
      })

      listening = true
      const address = server.address()
      if (address === null || typeof address === 'string') {
        throw new Error('TCP front end did not expose a socket address')
      }
      return { host: address.address, port: address.port }
    },
    async close() {
      if (!listening) {
        return
      }
      listening = false
      await new Promise<void>((resolve, reject) => {
        server.close((error) => {
          if (error) {
            reject(error)
          } else {
            resolve()
          }
        })
      })
    },
  }
}
