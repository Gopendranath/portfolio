import { readFile } from 'node:fs/promises'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import type { Duplex } from 'node:stream'
import { fileURLToPath } from 'node:url'
import { type WebSocket, WebSocketServer } from 'ws'
import type { Logger } from '../log.ts'
import { RateLimiter } from '../rate-limit.ts'
import type { RenderedSession } from '../server.ts'
import { SessionRegistry } from '../session-registry.ts'
import { copyScript, landingPage, terminalPage } from './pages.ts'
import { WebSocketStream } from './web-stream.ts'

const OPEN = 1
const MAX_FRAME_CHARS = 64 * 1024
const REJECT_BODIES = {
  rate: 'HTTP/1.1 429 Too Many Requests\r\nConnection: close\r\n\r\n',
  busy: 'HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\n\r\n',
  missing: 'HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n',
} as const

export interface WebSessionContext {
  readonly sessionId: string
  readonly ip: string
  readonly username: string
  readonly stream: WebSocketStream
}

export interface WebServerOptions {
  readonly host: string
  readonly port: number
  readonly maxSessions: number
  readonly maxSessionsPerIp: number
  readonly idleTimeoutMs: number
  readonly sessionTimeoutMs: number
  readonly rateLimitMax: number
  readonly rateLimitWindowMs: number
  readonly logger: Logger
  readonly staticDir?: string
  readonly renderSession: (context: WebSessionContext) => RenderedSession
}

export interface WebServer {
  listen(): Promise<{ port: number }>
  close(): Promise<void>
  readonly activeSessions: number
}

interface WebSessionState {
  readonly id: string
  readonly ip: string
  readonly openedAt: number
  readonly stream: WebSocketStream
  rendered: RenderedSession | undefined
  idleTimer: NodeJS.Timeout | undefined
  sessionTimer: NodeJS.Timeout | undefined
  closed: boolean
  closing: boolean
}

function defaultStaticDir(): string {
  return fileURLToPath(new URL('./web/', import.meta.url))
}

function clientIp(request: IncomingMessage): string {
  const fly = request.headers['fly-client-ip']
  if (typeof fly === 'string' && fly) {
    return fly
  }
  const forwarded = request.headers['x-forwarded-for']
  if (typeof forwarded === 'string' && forwarded) {
    return forwarded.split(',')[0]?.trim() || 'unknown'
  }
  return request.socket.remoteAddress ?? 'unknown'
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function send(response: ServerResponse, status: number, type: string, body: string): void {
  response.writeHead(status, {
    'content-type': type,
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
    'content-security-policy':
      "default-src 'self'; connect-src 'self' ws: wss:; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'",
  })
  response.end(body)
}

function sendHtml(response: ServerResponse, body: string): void {
  send(response, 200, 'text/html; charset=utf-8', body)
}

export function createWebServer(options: WebServerOptions): WebServer {
  const logger = options.logger
  const staticDir = options.staticDir ?? defaultStaticDir()
  const registry = new SessionRegistry({
    maxSessions: options.maxSessions,
    maxSessionsPerIp: options.maxSessionsPerIp,
  })
  const rateLimiter = new RateLimiter({
    max: options.rateLimitMax,
    windowMs: options.rateLimitWindowMs,
  })
  const sessions = new Set<WebSessionState>()
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_FRAME_CHARS })

  const asset = async (name: string): Promise<string | null> => {
    try {
      return await readFile(`${staticDir}${name}`, 'utf8')
    } catch {
      return null
    }
  }

  const server = createServer((request, response) => {
    void (async () => {
      const path = new URL(request.url ?? '/', 'http://localhost').pathname
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        send(response, 405, 'text/plain; charset=utf-8', 'method not allowed')
        return
      }

      if (path === '/') {
        sendHtml(response, landingPage())
        return
      }
      if (path === '/terminal') {
        sendHtml(response, terminalPage())
        return
      }
      if (path === '/copy.js') {
        send(response, 200, 'text/javascript; charset=utf-8', copyScript())
        return
      }
      if (path === '/terminal.js' || path === '/terminal.css') {
        const body = await asset(path)
        if (body === null) {
          send(response, 404, 'text/plain; charset=utf-8', 'not found')
          return
        }
        send(
          response,
          200,
          path.endsWith('.css') ? 'text/css; charset=utf-8' : 'text/javascript; charset=utf-8',
          body,
        )
        return
      }

      send(response, 404, 'text/plain; charset=utf-8', 'not found')
    })()
  })

  const teardown = async (
    state: WebSessionState,
    reason: string,
    message?: string,
  ): Promise<void> => {
    if (state.closed) {
      return
    }
    state.closed = true
    if (state.idleTimer) clearTimeout(state.idleTimer)
    if (state.sessionTimer) clearTimeout(state.sessionTimer)
    state.idleTimer = undefined
    state.sessionTimer = undefined
    sessions.delete(state)

    try {
      await state.rendered?.close(message)
    } catch (error) {
      logger.error('session_render_close_failed', {
        sessionId: state.id,
        error: error instanceof Error ? error.message : String(error),
      })
    }

    registry.release(state.id)
    logger.info('session_close', {
      sessionId: state.id,
      ip: state.ip,
      username: 'guest',
      reason,
      durationMs: Date.now() - state.openedAt,
    })
  }

  const startSession = (socket: WebSocket, id: string, ip: string): void => {
    const stream = new WebSocketStream({ socket, columns: 80, rows: 24 })
    const state: WebSessionState = {
      id,
      ip,
      openedAt: Date.now(),
      stream,
      rendered: undefined,
      idleTimer: undefined,
      sessionTimer: undefined,
      closed: false,
      closing: false,
    }
    sessions.add(state)
    logger.info('session_open', {
      sessionId: id,
      ip,
      username: 'guest',
      term: 'web',
      cols: stream.columns,
      rows: stream.rows,
    })

    const end = (reason: string, message?: string): void => {
      if (state.closed || state.closing) {
        return
      }
      state.closing = true
      void teardown(state, reason, message).finally(() => {
        if (socket.readyState === OPEN) {
          socket.close(1000)
        }
      })
    }

    const armIdle = (): void => {
      if (state.idleTimer) clearTimeout(state.idleTimer)
      state.idleTimer = setTimeout(() => {
        logger.info('timeout', { sessionId: id, kind: 'idle' })
        end('timeout', 'Session timed out. Reconnect anytime.')
      }, options.idleTimeoutMs)
    }

    armIdle()
    state.sessionTimer = setTimeout(() => {
      logger.info('timeout', { sessionId: id, kind: 'session' })
      end('timeout', 'Session limit reached. Reconnect anytime.')
    }, options.sessionTimeoutMs)

    socket.on('message', (data) => {
      if (state.closed) {
        return
      }
      armIdle()

      let message: unknown
      try {
        message = JSON.parse(data.toString())
      } catch {
        return
      }
      if (!isRecord(message)) {
        return
      }
      if (message.type === 'input' && typeof message.data === 'string') {
        stream.pushInput(message.data.slice(0, MAX_FRAME_CHARS))
        return
      }
      if (
        message.type === 'resize' &&
        typeof message.cols === 'number' &&
        typeof message.rows === 'number'
      ) {
        stream.resize(message.cols, message.rows)
      }
    })

    socket.on('close', () => {
      void teardown(state, 'disconnect')
    })
    socket.on('error', () => {
      void teardown(state, 'error')
    })

    try {
      state.rendered = options.renderSession({
        sessionId: id,
        ip,
        username: 'guest',
        stream,
      })
    } catch (error) {
      logger.error('session_render_failed', {
        sessionId: id,
        error: error instanceof Error ? error.message : String(error),
      })
      end('render-error')
    }
  }

  server.on('upgrade', (request: IncomingMessage, socket: Duplex, head: Buffer) => {
    const path = new URL(request.url ?? '/', 'http://localhost').pathname
    if (path !== '/ws') {
      socket.write(REJECT_BODIES.missing)
      socket.destroy()
      return
    }

    const ip = clientIp(request)
    if (!rateLimiter.allow(ip)) {
      logger.info('rejected', { ip, reason: 'rate-limit' })
      socket.write(REJECT_BODIES.rate)
      socket.destroy()
      return
    }

    const slot = registry.acquire(ip)
    if (!slot.ok) {
      logger.info('rejected', { ip, reason: slot.reason })
      socket.write(REJECT_BODIES.busy)
      socket.destroy()
      return
    }

    wss.handleUpgrade(request, socket, head, (webSocket) => {
      startSession(webSocket, slot.id, ip)
    })
  })

  return {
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
      const address = server.address()
      return { port: address !== null && typeof address === 'object' ? address.port : options.port }
    },
    async close() {
      await Promise.all(
        [...sessions].map((state) =>
          teardown(state, 'shutdown', 'Service restarting. Reconnect in a few seconds.'),
        ),
      )
      wss.close()
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()))
      })
    },
    get activeSessions() {
      return sessions.size
    },
  }
}
