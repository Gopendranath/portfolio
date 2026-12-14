import { connect } from 'node:net'
import { describe, expect, it } from 'vitest'
import { createTcpFrontEnd } from '../tcp-server.ts'

function collect(proxyMode: 'optional' | 'required'): Promise<{
  frontEnd: ReturnType<typeof createTcpFrontEnd>
  port: number
  socket: import('node:net').Socket
  data: string
  remoteAddress: string | undefined
}> {
  return new Promise((resolve, reject) => {
    let captured: import('node:net').Socket | undefined
    let data = ''
    const frontEnd = createTcpFrontEnd({
      host: '127.0.0.1',
      port: 0,
      proxyMode,
      onSocket(socket) {
        captured = socket
        socket.on('data', (chunk) => {
          data += chunk.toString()
        })
        socket.resume()
      },
    })

    frontEnd.listen().then(({ port }) => {
      const socket = connect(port, '127.0.0.1', () => {
        socket.write('PROXY TCP4 192.0.2.10 198.51.100.5 4242 22\r\nhello')
      })
      const timer = setTimeout(() => reject(new Error('socket not injected')), 2_000)
      const check = setInterval(() => {
        if (captured && data.length >= 5) {
          clearTimeout(timer)
          clearInterval(check)
          resolve({ frontEnd, port, socket, data, remoteAddress: captured.remoteAddress })
        }
      }, 10)
    })
  })
}

describe('createTcpFrontEnd', () => {
  it('strips a PROXY line, patches the address, and replays data', async () => {
    const result = await collect('optional')
    try {
      expect(result.remoteAddress).toBe('192.0.2.10')
      expect(result.data).toBe('hello')
    } finally {
      result.socket.destroy()
      await result.frontEnd.close()
    }
  })

  it('closes a required connection with no PROXY line', async () => {
    const frontEnd = createTcpFrontEnd({
      host: '127.0.0.1',
      port: 0,
      proxyMode: 'required',
      onSocket: () => {
        throw new Error('must not inject')
      },
    })
    const { port } = await frontEnd.listen()
    const closed = await new Promise<boolean>((resolve) => {
      const socket = connect(port, '127.0.0.1', () => socket.write('SSH-2.0-test\r\n'))
      socket.on('close', () => resolve(true))
      socket.on('error', () => resolve(true))
      setTimeout(() => resolve(false), 2_000)
    })
    await frontEnd.close()
    expect(closed).toBe(true)
  })

  it('closes a connection that stalls before a complete PROXY header', async () => {
    const frontEnd = createTcpFrontEnd({
      host: '127.0.0.1',
      port: 0,
      proxyMode: 'required',
      headerTimeoutMs: 100,
      onSocket: () => {
        throw new Error('must not inject')
      },
    })
    const { port } = await frontEnd.listen()
    expect(frontEnd.server.maxConnections).toBe(64)

    const closed = await new Promise<boolean>((resolve) => {
      const socket = connect(port, '127.0.0.1', () => socket.write('PROX'))
      socket.on('close', () => resolve(true))
      socket.on('error', () => resolve(true))
      setTimeout(() => resolve(false), 2_000)
    })
    await frontEnd.close()
    expect(closed).toBe(true)
  })

  it('closes an oversized or malformed PROXY header', async () => {
    const frontEnd = createTcpFrontEnd({
      host: '127.0.0.1',
      port: 0,
      proxyMode: 'required',
      onSocket: () => {
        throw new Error('must not inject')
      },
    })
    const { port } = await frontEnd.listen()
    const closed = await new Promise<boolean>((resolve) => {
      const socket = connect(port, '127.0.0.1', () =>
        socket.write(`PROXY TCP4 ${'x'.repeat(200)}\r\n`),
      )
      socket.on('close', () => resolve(true))
      socket.on('error', () => resolve(true))
      setTimeout(() => resolve(false), 2_000)
    })
    await frontEnd.close()
    expect(closed).toBe(true)
  })
})
