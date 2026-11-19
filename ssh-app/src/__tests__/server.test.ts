import { connect as connectSocket, createServer } from 'node:net'
import ssh2 from 'ssh2'
import { afterEach, describe, expect, it } from 'vitest'
import { renderApp } from '../app/render.tsx'
import { createLogger } from '../log.ts'
import { createSshServer, type SshServer } from '../server.ts'

const { Client, utils } = ssh2
const hostKey = utils.generateKeyPairSync('ed25519').private
const servers: Array<{ server: SshServer; port: number }> = []

async function start(
  overrides: Partial<Parameters<typeof createSshServer>[0]> = {},
): Promise<{ server: SshServer; port: number }> {
  const server = createSshServer({
    hostKeyPem: hostKey,
    host: '127.0.0.1',
    port: 0,
    proxyProtocol: 'off',
    maxSessions: 4,
    maxSessionsPerIp: 2,
    authTimeoutMs: 2_000,
    idleTimeoutMs: 5_000,
    sessionTimeoutMs: 20_000,
    rateLimitMax: 10,
    rateLimitWindowMs: 60_000,
    logger: createLogger(),
    renderSession: renderApp,
    ...overrides,
  })
  const address = await server.listen()
  const entry = { server, port: address.port }
  servers.push(entry)
  return entry
}

function connect(port: number, username = 'tester') {
  return new Promise<InstanceType<typeof Client>>((resolve, reject) => {
    const client = new Client()
    client
      .on('ready', () => resolve(client))
      .on('error', reject)
      .connect({ host: '127.0.0.1', port, username })
  })
}

function shell(client: InstanceType<typeof Client>, term = 'xterm-256color') {
  return new Promise<import('ssh2').ClientChannel>((resolve, reject) => {
    client.shell({ term, cols: 80, rows: 24 }, (err, channel) =>
      err ? reject(err) : resolve(channel),
    )
  })
}

afterEach(async () => {
  await Promise.all(servers.splice(0).map(({ server }) => server.close('test done')))
})

describe('ssh server', () => {
  it('accepts no-auth shell, renders the portfolio, and quits on q', async () => {
    const { port } = await start()
    const client = await connect(port)
    const output = await new Promise<string>((resolve, reject) => {
      let buffer = ''
      let sent = false
      client.shell({ term: 'xterm-256color', cols: 80, rows: 24 }, (err, stream) => {
        if (err) return reject(err)
        stream.on('data', (chunk: Buffer) => {
          buffer += chunk.toString()
          if (!sent && buffer.includes('Gopendranath Sasmal')) {
            sent = true
            setTimeout(() => stream.write('q'), 100)
          }
        })
        stream.on('close', () => resolve(buffer))
      })
      setTimeout(() => reject(new Error('shell did not close')), 10_000)
    })

    expect(output).toContain('Gopendranath Sasmal')
    client.end()
  })

  it('reports username, term, and resized pty dimensions', async () => {
    let pty: import('../stream.ts').PtyStream | undefined
    const seen: Array<{ username: string; term: string }> = []
    const { port } = await start({
      renderSession(ctx) {
        pty = ctx.stream
        seen.push({ username: ctx.username, term: ctx.term })
        ctx.stream.on('data', () => {})
        return { close: () => Promise.resolve() }
      },
    })

    const client = await connect(port, 'alice')
    const stream = await shell(client, 'screen-256color')
    stream.setWindow(40, 120, 0, 0)
    await new Promise((resolve) => setTimeout(resolve, 100))
    stream.end()
    client.end()

    expect(seen[0]).toEqual({ username: 'alice', term: 'screen-256color' })
    expect(pty?.columns).toBe(120)
    expect(pty?.rows).toBe(40)
  })

  it('enforces the per-IP cap', async () => {
    const { port } = await start({ maxSessionsPerIp: 1 })
    const first = await connect(port)
    await shell(first)

    const closed = await new Promise<boolean>((resolve) => {
      const second = new Client()
      second
        .on('close', () => resolve(true))
        .on('error', () => resolve(true))
        .connect({ host: '127.0.0.1', port, username: 'second' })
      setTimeout(() => resolve(false), 2_000)
    })

    first.end()
    expect(closed).toBe(true)
  })

  it('rejects exec requests', async () => {
    const { port } = await start()
    const client = await connect(port)
    const error = await new Promise<Error | undefined>((resolve) => {
      client.exec('id', (err) => resolve(err))
    })
    expect(error).toBeInstanceOf(Error)
    client.end()
  })

  it('releases the slot when the client disconnects', async () => {
    const { server, port } = await start({ maxSessionsPerIp: 1 })
    const first = await connect(port)
    const stream = await shell(first)
    stream.end()
    first.end()

    await new Promise<void>((resolve) => {
      const timer = setInterval(() => {
        if (server.activeSessions === 0) {
          clearInterval(timer)
          resolve()
        }
      }, 20)
      setTimeout(() => {
        clearInterval(timer)
        resolve()
      }, 2_000)
    })
    expect(server.activeSessions).toBe(0)

    const second = await connect(port)
    expect(second).toBeDefined()
    second.end()
  })

  it('rate-limits new connections from one IP', async () => {
    const { port } = await start({ rateLimitMax: 1 })
    await connect(port)

    const closed = await new Promise<boolean>((resolve) => {
      const second = new Client()
      second
        .on('close', () => resolve(true))
        .on('error', () => resolve(true))
        .connect({ host: '127.0.0.1', port, username: 'second' })
      setTimeout(() => resolve(false), 2_000)
    })
    expect(closed).toBe(true)
  })

  it('keys the session to the PROXY source IP', async () => {
    const seen: string[] = []
    const { port } = await start({
      proxyProtocol: 'required',
      renderSession(ctx) {
        seen.push(ctx.ip)
        ctx.stream.on('data', () => {})
        return { close: () => Promise.resolve() }
      },
    })

    const proxy = createServer((incoming) => {
      const upstream = connectSocket(port, '127.0.0.1', () => {
        upstream.write(`PROXY TCP4 203.0.113.7 127.0.0.1 40000 ${port}\r\n`)
        incoming.pipe(upstream).pipe(incoming)
      })
    })
    const proxyPort = await new Promise<number>((resolve, reject) => {
      proxy.once('error', reject)
      proxy.listen(0, '127.0.0.1', () => {
        const address = proxy.address()
        if (address !== null && typeof address !== 'string') {
          resolve(address.port)
        } else {
          reject(new Error('proxy did not bind'))
        }
      })
    })

    try {
      const client = await connect(proxyPort, 'proxied')
      const stream = await shell(client)
      expect(seen[0]).toBe('203.0.113.7')
      stream.end()
      client.end()
    } finally {
      await new Promise<void>((resolve) => proxy.close(() => resolve()))
    }
  })
})
