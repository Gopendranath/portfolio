export type ProxyMode = 'off' | 'optional' | 'required'
export type LogLevel = 'info' | 'debug'

export interface AppConfig {
  readonly sshPort: number
  readonly sshHost: string
  readonly proxyProtocol: ProxyMode
  readonly maxSessions: number
  readonly maxSessionsPerIp: number
  readonly authTimeoutMs: number
  readonly idleTimeoutMs: number
  readonly sessionTimeoutMs: number
  readonly rateLimitMax: number
  readonly rateLimitWindowMs: number
  readonly healthPort: number
  readonly healthHost: string
  readonly webPort: number
  readonly webHost: string
  readonly hostKeyPath: string
  readonly hostKeyBase64: string | undefined
  readonly hostKeyPem: string | undefined
  readonly chatApiUrl: string | undefined
  readonly sshPairUrl: string
  readonly sshPairingSecret: string | undefined
  readonly chatMaxMessages: number
  readonly logLevel: LogLevel
}

function readString(env: NodeJS.ProcessEnv, key: string, fallback: string): string {
  const value = env[key]?.trim()
  return value === undefined || value === '' ? fallback : value
}

function readOptional(env: NodeJS.ProcessEnv, key: string): string | undefined {
  const value = env[key]?.trim()
  return value === undefined || value === '' ? undefined : value
}

function readInt(env: NodeJS.ProcessEnv, key: string, fallback: number): number {
  const raw = env[key]?.trim()
  if (raw === undefined || raw === '') {
    return fallback
  }
  if (!/^\d+$/.test(raw)) {
    throw new Error(`${key} must be a positive integer`)
  }
  const value = Number(raw)
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new Error(`${key} must be a positive integer`)
  }
  return value
}

function readProxyMode(env: NodeJS.ProcessEnv): ProxyMode {
  const value = readString(env, 'PROXY_PROTOCOL', 'off')
  if (value === 'off' || value === 'optional' || value === 'required') {
    return value
  }
  throw new Error(`PROXY_PROTOCOL must be off, optional, or required, got ${value}`)
}

function readLogLevel(env: NodeJS.ProcessEnv): LogLevel {
  const value = readString(env, 'LOG_LEVEL', 'info')
  if (value === 'info' || value === 'debug') {
    return value
  }
  throw new Error(`LOG_LEVEL must be info or debug, got ${value}`)
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  return {
    sshPort: readInt(env, 'SSH_PORT', 2222),
    sshHost: readString(env, 'SSH_HOST', '0.0.0.0'),
    proxyProtocol: readProxyMode(env),
    maxSessions: readInt(env, 'MAX_SESSIONS', 16),
    maxSessionsPerIp: readInt(env, 'MAX_SESSIONS_PER_IP', 3),
    authTimeoutMs: readInt(env, 'AUTH_TIMEOUT_MS', 30_000),
    idleTimeoutMs: readInt(env, 'IDLE_TIMEOUT_MS', 300_000),
    sessionTimeoutMs: readInt(env, 'SESSION_TIMEOUT_MS', 1_200_000),
    rateLimitMax: readInt(env, 'RATE_LIMIT_MAX', 10),
    rateLimitWindowMs: readInt(env, 'RATE_LIMIT_WINDOW_MS', 60_000),
    healthPort: readInt(env, 'HEALTH_PORT', 8080),
    healthHost: readString(env, 'HEALTH_HOST', '0.0.0.0'),
    webPort: readInt(env, 'WEB_PORT', 8081),
    webHost: readString(env, 'WEB_HOST', '0.0.0.0'),
    hostKeyPath: readString(env, 'HOST_KEY_PATH', './host.key'),
    hostKeyBase64: readOptional(env, 'SSH_HOST_KEY_B64'),
    hostKeyPem: readOptional(env, 'SSH_HOST_KEY'),
    chatApiUrl: readOptional(env, 'CHAT_API_URL')?.replace(/\/+$/, ''),
    sshPairUrl: readString(env, 'SSH_PAIR_URL', 'https://gopendra.is-a.dev/ssh').replace(
      /\/+$/,
      '',
    ),
    sshPairingSecret: readOptional(env, 'SSH_PAIRING_SECRET'),
    chatMaxMessages: readInt(env, 'CHAT_MAX_MESSAGES', 20),
    logLevel: readLogLevel(env),
  }
}
