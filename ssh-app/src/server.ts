import type { ClientInfo, Connection, Session } from 'ssh2'
import ssh2 from 'ssh2'
import type { ProxyMode } from './config.ts'
import type { Logger } from './log.ts'
import { RateLimiter } from './rate-limit.ts'
import { SessionRegistry } from './session-registry.ts'
import { createPtyStream, type PtyStream } from './stream.ts'
import { createTcpFrontEnd, type TcpFrontEnd } from './tcp-server.ts'
import { sanitizeUsername } from './text.ts'

const { Server } = ssh2

const GRACEFUL_CLOSE_MS = 3_000
const RENDER_CLOSE_TIMEOUT_MS = 1_000
const DEFAULT_TERM = 'xterm-256color'
const DEFAULT_COLS = 80
const DEFAULT_ROWS = 24

function withTimeout(promise: Promise<void>, timeoutMs: number): Promise<void> {
  let timer: NodeJS.Timeout | undefined
  const timeout = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, timeoutMs)
  })
  return Promise.race([promise, timeout]).finally(() => {
    if (timer) clearTimeout(timer)
  })
}

export interface SshSessionContext {
  readonly sessionId: string
  readonly username: string
  readonly ip: string
  readonly term: string
  readonly stream: PtyStream
}

export interface RenderedSession {
  close(message?: string): Promise<void>
}

export interface SshServerOptions {
  readonly hostKeyPem: string
  readonly host: string
  readonly port: number
  readonly proxyProtocol: ProxyMode
  readonly maxSessions: number
  readonly maxSessionsPerIp: number
  readonly authTimeoutMs: number
  readonly idleTimeoutMs: number
  readonly sessionTimeoutMs: number
  readonly rateLimitMax: number
  readonly rateLimitWindowMs: number
  readonly logger: Logger
  readonly renderSession: (ctx: SshSessionContext) => RenderedSession
}

export interface SshServer {
  listen(): Promise<{ host: string; port: number }>
  close(message?: string): Promise<void>
  readonly activeSessions: number
}

interface ClientState {
  readonly id: string
  readonly ip: string
  username: string
  readonly openedAt: number
  authTimer: NodeJS.Timeout | undefined
  idleTimer: NodeJS.Timeout | undefined
  sessionTimer: NodeJS.Timeout | undefined
  stream: PtyStream | undefined
  rendered: RenderedSession | undefined
  sessionAccepted: boolean
  closed: boolean
  closing: boolean
}

interface PtyDimensions {
  term: string
  cols: number
  rows: number
}

export function createSshServer(options: SshServerOptions): SshServer {
  const logger = options.logger
  const registry = new SessionRegistry({
    maxSessions: options.maxSessions,
    maxSessionsPerIp: options.maxSessionsPerIp,
  })
  const rateLimiter = new RateLimiter({
    max: options.rateLimitMax,
    windowMs: options.rateLimitWindowMs,
  })
  const connections = new Map<Connection, ClientState>()
  const shells = new Set<Connection>()
  let frontEnd: TcpFrontEnd | undefined
  let closing = false

  const clearTimers = (state: ClientState): void => {
    if (state.authTimer) clearTimeout(state.authTimer)
    if (state.idleTimer) clearTimeout(state.idleTimer)
    if (state.sessionTimer) clearTimeout(state.sessionTimer)
    state.authTimer = undefined
    state.idleTimer = undefined
    state.sessionTimer = undefined
  }

  const closeClient = (client: Connection): void => {
    try {
      client.end()
    } catch {
      // The transport is already gone.
    }
  }

  const closeShell = async (
    client: Connection,
    reason: string,
    message?: string,
  ): Promise<void> => {
    const state = connections.get(client)
    if (state === undefined || state.closed || state.closing) {
      return
    }
    state.closing = true
    clearTimers(state)

    if (state.rendered) {
      try {
        await withTimeout(state.rendered.close(message), RENDER_CLOSE_TIMEOUT_MS)
      } catch (error) {
        logger.error('session_render_close_failed', {
          sessionId: state.id,
          error: error instanceof Error ? error.message : String(error),
        })
      }
    }

    state.closed = true
    shells.delete(client)
    connections.delete(client)
    registry.release(state.id)
    logger.info('session_close', {
      sessionId: state.id,
      ip: state.ip,
      username: state.username,
      reason,
      durationMs: Date.now() - state.openedAt,
    })
  }

  const onSession = (client: Connection, state: ClientState, session: Session): void => {
    let pty: PtyDimensions = {
      term: DEFAULT_TERM,
      cols: DEFAULT_COLS,
      rows: DEFAULT_ROWS,
    }

    session.on('pty', (accept, _reject, info) => {
      pty = {
        term: info.term || DEFAULT_TERM,
        cols: info.cols,
        rows: info.rows,
      }
      accept?.()
    })

    session.on('window-change', (accept, _reject, info) => {
      pty = { ...pty, cols: info.cols, rows: info.rows }
      state.stream?.resize(info.cols, info.rows)
      accept?.()
    })

    session.on('shell', (accept, reject) => {
      if (state.stream !== undefined || state.closed) {
        reject()
        return
      }

      const channel = accept()
      const stream = createPtyStream(channel, pty, () => armIdle())
      state.stream = stream
      shells.add(client)
      logger.info('session_open', {
        sessionId: state.id,
        ip: state.ip,
        username: state.username,
        term: pty.term,
        cols: stream.columns,
        rows: stream.rows,
      })

      function armIdle(): void {
        if (state.idleTimer) clearTimeout(state.idleTimer)
        state.idleTimer = setTimeout(() => {
          logger.info('timeout', { sessionId: state.id, kind: 'idle' })
          void closeShell(client, 'timeout', 'Session timed out. Reconnect anytime.').finally(() =>
            closeClient(client),
          )
        }, options.idleTimeoutMs)
      }

      stream.once('close', () => {
        void closeShell(client, 'stream-close')
      })

      armIdle()
      state.sessionTimer = setTimeout(() => {
        logger.info('timeout', { sessionId: state.id, kind: 'session' })
        void closeShell(client, 'timeout', 'Session limit reached. Reconnect anytime.').finally(
          () => closeClient(client),
        )
      }, options.sessionTimeoutMs)

      try {
        state.rendered = options.renderSession({
          sessionId: state.id,
          username: state.username,
          ip: state.ip,
          term: pty.term,
          stream,
        })
      } catch (error) {
        logger.error('session_render_failed', {
          sessionId: state.id,
          error: error instanceof Error ? error.message : String(error),
        })
        void closeShell(client, 'render-error')
      }
    })

    session.on('exec', (_accept, reject) => reject())
    session.on('sftp', (_accept, reject) => reject())
    session.on('x11', (_accept, reject) => reject())
    session.on('auth-agent', (_accept, reject) => reject())
  }

  const onConnection = (client: Connection, info: ClientInfo): void => {
    const ip = info.ip || 'unknown'

    if (closing) {
      closeClient(client)
      return
    }

    if (!rateLimiter.allow(ip)) {
      logger.info('rejected', { ip, reason: 'rate-limit' })
      closeClient(client)
      return
    }

    const slot = registry.acquire(ip)
    if (!slot.ok) {
      logger.info('rejected', { ip, reason: slot.reason })
      closeClient(client)
      return
    }

    const state: ClientState = {
      id: slot.id,
      ip,
      username: 'guest',
      openedAt: Date.now(),
      authTimer: undefined,
      idleTimer: undefined,
      sessionTimer: undefined,
      stream: undefined,
      rendered: undefined,
      sessionAccepted: false,
      closed: false,
      closing: false,
    }
    connections.set(client, state)

    state.authTimer = setTimeout(() => {
      logger.info('timeout', { sessionId: state.id, kind: 'auth' })
      closeClient(client)
    }, options.authTimeoutMs)

    client.on('authentication', (ctx) => {
      state.username = sanitizeUsername(ctx.username)
      if (ctx.method === 'none' || ctx.method === 'password') {
        ctx.accept()
        return
      }
      ctx.reject(['none', 'password'])
    })

    client.on('ready', () => {
      if (state.authTimer) {
        clearTimeout(state.authTimer)
        state.authTimer = undefined
      }

      state.idleTimer = setTimeout(() => {
        logger.info('timeout', { sessionId: state.id, kind: 'pre-shell' })
        void closeShell(client, 'timeout', 'Session timed out. Reconnect anytime.').finally(() =>
          closeClient(client),
        )
      }, options.idleTimeoutMs)

      client.on('session', (accept, reject) => {
        if (state.sessionAccepted) {
          reject()
          return
        }
        state.sessionAccepted = true
        onSession(client, state, accept())
      })
    })

    client.on('tcpip', (_accept, reject) => reject())
    client.on('openssh.streamlocal', (_accept, reject) => reject())
    client.on('request', (_accept, reject) => reject?.())
    client.on('error', (error) => {
      logger.error('client_error', {
        sessionId: state.id,
        error: error.message,
      })
    })
    client.on('close', () => {
      void closeShell(client, 'disconnect')
    })
  }

  const sshServer = new Server(
    {
      hostKeys: [options.hostKeyPem],
      ident: 'portfolio-ssh',
    },
    onConnection,
  )

  return {
    async listen() {
      frontEnd = createTcpFrontEnd({
        host: options.host,
        port: options.port,
        proxyMode: options.proxyProtocol,
        logger,
        onSocket: (socket) => sshServer.injectSocket(socket),
      })
      return frontEnd.listen()
    },
    async close(message) {
      if (closing) {
        return
      }
      closing = true

      const clients = [...connections.keys()]
      const graceful = Promise.all(clients.map((client) => closeShell(client, 'shutdown', message)))
      await Promise.race([
        graceful,
        new Promise<void>((resolve) => setTimeout(resolve, GRACEFUL_CLOSE_MS)),
      ])

      for (const client of clients) {
        closeClient(client)
      }

      await frontEnd?.close()
    },
    get activeSessions() {
      return shells.size
    },
  }
}
