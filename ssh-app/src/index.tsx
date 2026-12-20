import './force-color.ts'
import { renderApp } from './app/render.tsx'
import { toChatConfig } from './chat/config.ts'
import { loadConfig } from './config.ts'
import { createHealthServer } from './health.ts'
import { loadHostKey } from './host-key.ts'
import { createLogger } from './log.ts'
import { createSshServer } from './server.ts'
import { createWebServer } from './web/web-server.ts'

const VERSION = process.env.APP_VERSION ?? 'dev'

async function main(): Promise<void> {
  const config = loadConfig()
  const logger = createLogger()
  const hostKey = await loadHostKey({
    hostKeyBase64: config.hostKeyBase64,
    hostKeyPem: config.hostKeyPem,
    hostKeyPath: config.hostKeyPath,
  })

  if (hostKey.source === 'generated') {
    logger.info('host_key_generated', { path: config.hostKeyPath })
  }

  const ssh = createSshServer({
    hostKeyPem: hostKey.pem,
    host: config.sshHost,
    port: config.sshPort,
    proxyProtocol: config.proxyProtocol,
    maxSessions: config.maxSessions,
    maxSessionsPerIp: config.maxSessionsPerIp,
    authTimeoutMs: config.authTimeoutMs,
    idleTimeoutMs: config.idleTimeoutMs,
    sessionTimeoutMs: config.sessionTimeoutMs,
    rateLimitMax: config.rateLimitMax,
    rateLimitWindowMs: config.rateLimitWindowMs,
    logger,
    renderSession: (ctx) =>
      renderApp({ username: ctx.username, stream: ctx.stream, chat: toChatConfig(config) }),
  })

  const web = createWebServer({
    host: config.webHost,
    port: config.webPort,
    maxSessions: config.maxSessions,
    maxSessionsPerIp: config.maxSessionsPerIp,
    idleTimeoutMs: config.idleTimeoutMs,
    sessionTimeoutMs: config.sessionTimeoutMs,
    rateLimitMax: config.rateLimitMax,
    rateLimitWindowMs: config.rateLimitWindowMs,
    logger,
    renderSession: (ctx) =>
      renderApp({ username: ctx.username, stream: ctx.stream, chat: toChatConfig(config) }),
  })

  const health = createHealthServer({
    host: config.healthHost,
    port: config.healthPort,
    getSnapshot: () => ({
      sessions: ssh.activeSessions + web.activeSessions,
      uptime: Math.floor(process.uptime()),
      version: VERSION,
    }),
  })

  const sshAddress = await ssh.listen()
  await health.listen()
  const webAddress = await web.listen()

  logger.info('startup', {
    sshPort: sshAddress.port,
    healthPort: config.healthPort,
    webPort: webAddress.port,
    proxyProtocol: config.proxyProtocol,
    hostKeyFingerprint: hostKey.fingerprint,
    hostKeySource: hostKey.source,
  })

  let shuttingDown = false
  const shutdown = async (signal: string): Promise<void> => {
    if (shuttingDown) {
      return
    }
    shuttingDown = true
    logger.info('shutdown', { signal })
    try {
      await web.close()
      await ssh.close('Service restarting. Reconnect in a few seconds.')
      await health.close()
    } catch (error) {
      logger.error('shutdown_failed', {
        error: error instanceof Error ? error.message : String(error),
      })
    }
    process.exit(0)
  }

  process.on('SIGTERM', () => void shutdown('SIGTERM'))
  process.on('SIGINT', () => void shutdown('SIGINT'))
  process.on('unhandledRejection', (reason) => {
    logger.error('unhandled_rejection', { reason: String(reason) })
    process.exit(1)
  })
}

main().catch((error: unknown) => {
  console.error(error)
  process.exit(1)
})
