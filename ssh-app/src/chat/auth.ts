import { normalizeSshPairCode } from '../../../src/lib/ssh-pair/code.ts'

export class PairingError extends Error {
  readonly code: string
  readonly status: number

  constructor(message: string, code: string, status = 0) {
    super(message)
    this.name = 'PairingError'
    this.code = code
    this.status = status
  }
}

export interface PairingStart {
  readonly code: string
  readonly secret: string
  readonly expiresAt: string
  readonly pairUrl: string
}

export interface PairingOptions {
  readonly apiUrl: string
  readonly pairUrl: string
  readonly pairingSecret: string
  readonly fetchImpl?: typeof fetch
  readonly pollMs?: number
}

export type PairingPoll =
  | { readonly status: 'pending' }
  | { readonly status: 'linked'; readonly token: string; readonly expiresAt: string }

interface ErrorBody {
  error?: { code?: string; message?: string }
}

const DEFAULT_POLL_MS = 2000

function abortError(signal: AbortSignal): unknown {
  return signal.reason ?? new DOMException('The pairing was cancelled', 'AbortError')
}

async function readError(response: Response): Promise<ErrorBody> {
  try {
    return (await response.json()) as ErrorBody
  } catch {
    return {}
  }
}

async function assertOk(response: Response): Promise<void> {
  if (response.ok) {
    return
  }

  const body = await readError(response)
  const message = body.error?.message ?? `Pairing request failed with status ${response.status}`
  const codeByStatus: Record<number, string> = {
    401: 'UNAUTHORIZED',
    403: 'UNAUTHORIZED',
    404: 'NOT_FOUND',
    410: 'EXPIRED',
    503: 'CHAT_UNAVAILABLE',
  }
  throw new PairingError(message, codeByStatus[response.status] ?? 'CHAT_ERROR', response.status)
}

function trimUrl(url: string): string {
  return url.replace(/\/+$/, '')
}

export async function startPairing(
  options: PairingOptions,
  signal?: AbortSignal,
): Promise<PairingStart> {
  if (signal?.aborted) {
    throw abortError(signal)
  }

  const fetchImpl = options.fetchImpl ?? fetch
  const response = await fetchImpl(`${trimUrl(options.apiUrl)}/api/ssh/pair/start`, {
    method: 'POST',
    headers: { authorization: `Bearer ${options.pairingSecret}` },
    signal,
  })
  await assertOk(response)

  const body = (await response.json()) as {
    code?: unknown
    secret?: unknown
    expiresAt?: unknown
  }
  if (
    typeof body.code !== 'string' ||
    typeof body.secret !== 'string' ||
    typeof body.expiresAt !== 'string'
  ) {
    throw new PairingError('The pairing service returned an invalid response', 'CHAT_ERROR')
  }

  return {
    code: body.code,
    secret: body.secret,
    expiresAt: body.expiresAt,
    pairUrl: options.pairUrl,
  }
}

export async function pollPairing(
  start: PairingStart,
  options: PairingOptions,
  signal?: AbortSignal,
): Promise<PairingPoll> {
  if (signal?.aborted) {
    throw abortError(signal)
  }

  const fetchImpl = options.fetchImpl ?? fetch
  const code = normalizeSshPairCode(start.code)
  if (!code) {
    throw new PairingError('The pairing code is invalid', 'NOT_FOUND')
  }

  const response = await fetchImpl(`${trimUrl(options.apiUrl)}/api/ssh/pair/poll`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ code, secret: start.secret }),
    signal,
  })
  await assertOk(response)

  const body = (await response.json()) as {
    status?: unknown
    token?: unknown
    expiresAt?: unknown
  }
  if (body.status === 'pending') {
    return { status: 'pending' }
  }
  if (
    body.status === 'linked' &&
    typeof body.token === 'string' &&
    typeof body.expiresAt === 'string'
  ) {
    return { status: 'linked', token: body.token, expiresAt: body.expiresAt }
  }

  throw new PairingError('The pairing service returned an invalid response', 'CHAT_ERROR')
}

function sleep(ms: number, signal: AbortSignal | undefined): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(abortError(signal))
      return
    }

    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)

    function onAbort(): void {
      clearTimeout(timer)
      reject(abortError(signal as AbortSignal))
    }

    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

export async function waitForPairing(
  start: PairingStart,
  options: PairingOptions,
  signal?: AbortSignal,
): Promise<{ token: string; expiresAt: string }> {
  const expiresAt = Date.parse(start.expiresAt)
  if (Number.isFinite(expiresAt) && expiresAt <= Date.now()) {
    throw new PairingError('The pairing code expired', 'EXPIRED')
  }

  const pollMs = options.pollMs ?? DEFAULT_POLL_MS
  while (true) {
    if (signal?.aborted) {
      throw abortError(signal)
    }
    if (Number.isFinite(expiresAt) && expiresAt <= Date.now()) {
      throw new PairingError('The pairing code expired', 'EXPIRED')
    }

    const result = await pollPairing(start, options, signal)
    if (result.status === 'linked') {
      return { token: result.token, expiresAt: result.expiresAt }
    }

    await sleep(pollMs, signal)
  }
}
