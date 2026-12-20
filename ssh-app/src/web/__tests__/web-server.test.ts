import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { WebSocket } from 'ws'
import type { Logger } from '../../log.ts'
import { createWebServer, type WebServer } from '../web-server.ts'

const logger: Logger = { info: vi.fn(), error: vi.fn() }

function waitFor(predicate: () => boolean, timeoutMs = 2_000): Promise<void> {
  return new Promise((resolve, reject) => {
    const started = Date.now()
    const timer = setInterval(() => {
      if (predicate()) {
        clearInterval(timer)
        resolve()
      } else if (Date.now() - started > timeoutMs) {
        clearInterval(timer)
        reject(new Error('timed out'))
      }
    }, 10)
  })
}

describe('web server', () => {
  let staticDir: string
  let server: WebServer
  let port: number
  const received: string[] = []
  const outputs: string[] = []
  let closed: number

  beforeEach(async () => {
    received.length = 0
    outputs.length = 0
    closed = 0
    staticDir = await mkdtemp(join(tmpdir(), 'ssh-web-'))
    await writeFile(join(staticDir, 'terminal.js'), 'console.log("terminal")')
    await writeFile(join(staticDir, 'terminal.css'), '.xterm{}')

    server = createWebServer({
      host: '127.0.0.1',
      port: 0,
      maxSessions: 4,
      maxSessionsPerIp: 2,
      idleTimeoutMs: 60_000,
      sessionTimeoutMs: 120_000,
      rateLimitMax: 10,
      rateLimitWindowMs: 60_000,
      logger,
      staticDir,
      renderSession: (context) => {
        context.stream.on('data', (chunk: Buffer) => received.push(chunk.toString()))
        context.stream.write('welcome')
        return {
          async close() {
            closed += 1
          },
        }
      },
    })
    port = (await server.listen()).port
  })

  afterEach(async () => {
    await server.close()
    await rm(staticDir, { recursive: true, force: true })
  })

  it('serves the landing page, terminal page, and assets', async () => {
    const landing = await fetch(`http://127.0.0.1:${port}/`)
    expect(landing.status).toBe(200)
    expect(await landing.text()).toContain('ssh ssh.gopendra.is-a.dev')

    const terminal = await fetch(`http://127.0.0.1:${port}/terminal`)
    expect(terminal.status).toBe(200)
    expect(await terminal.text()).toContain('id="terminal"')

    const script = await fetch(`http://127.0.0.1:${port}/terminal.js`)
    expect(script.status).toBe(200)
    expect(await script.text()).toContain('terminal')

    const style = await fetch(`http://127.0.0.1:${port}/terminal.css`)
    expect(style.status).toBe(200)

    const missing = await fetch(`http://127.0.0.1:${port}/nope`)
    expect(missing.status).toBe(404)
  })

  it('renders a session over the websocket and forwards input', async () => {
    const socket = new WebSocket(`ws://127.0.0.1:${port}/ws`)
    const messages: string[] = []
    socket.on('message', (data) => messages.push(data.toString()))
    await new Promise((resolve) => socket.once('open', resolve))

    await waitFor(() => messages.join('').includes('welcome'))
    expect(outputs).toEqual([])

    socket.send(JSON.stringify({ type: 'input', data: '6' }))
    await waitFor(() => received.join('').includes('6'))

    socket.send(JSON.stringify({ type: 'resize', cols: 120, rows: 40 }))
    await waitFor(() => server.activeSessions === 1)

    socket.close()
    await waitFor(() => closed === 1)
  })

  it('rejects non-websocket upgrades', async () => {
    const socket = new WebSocket(`ws://127.0.0.1:${port}/nope`)
    const failed = await new Promise<boolean>((resolve) => {
      socket.once('error', () => resolve(true))
      socket.once('open', () => resolve(false))
    })
    expect(failed).toBe(true)
  })
})
