// @vitest-environment node
import { Hono } from 'hono'
import type { ContentfulStatusCode } from 'hono/utils/http-status'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../chat/db', () => ({
  getPool: vi.fn(() => ({ query: vi.fn() })),
}))

vi.mock('../http/app-user', () => ({
  requireAppUser: vi.fn(async (_context, validate) => {
    const input = validate ? await validate() : undefined
    return {
      pool: { query: vi.fn() },
      app: { user: { authUserId: 'auth-user-1' } },
      input,
    }
  }),
}))

vi.mock('../chat/ssh-pairings', () => ({
  SSH_PAIRING_TTL_MS: 600_000,
  cleanupExpiredPairings: vi.fn(),
  createPairing: vi.fn(),
  bindPairingForUser: vi.fn(),
  pollPairing: vi.fn(),
  generatePairingCode: vi.fn(() => 'ABCDEFGH'),
  generatePairingSecret: vi.fn(() => 'pairing-secret'),
  hashPairingSecret: vi.fn(() => 'pairing-hash'),
}))

import { toApiError } from '../chat/errors'
import { bindPairingForUser, createPairing, pollPairing } from '../chat/ssh-pairings'
import { verifySshChatToken } from '../chat/ssh-token'
import { sshPairRouter } from '../routes/ssh-pair'

const startSecret = 'start-secret-0123456789abcdef'
const tokenSecret = 'token-secret-0123456789abcdefghijklmn'
const originalStart = process.env.SSH_PAIRING_SECRET
const originalToken = process.env.SSH_CHAT_JWT_SECRET

function app() {
  return new Hono()
    .onError((error, context) => {
      const apiError = toApiError(error)
      return context.json(apiError.toJSON(), apiError.status as ContentfulStatusCode)
    })
    .route('/', sshPairRouter)
}

function request(path: string, init: RequestInit = {}) {
  return app().request(path, init)
}

function startRequest(headers: Record<string, string> = {}) {
  return request('/api/ssh/pair/start', {
    method: 'POST',
    headers: { authorization: `Bearer ${startSecret}`, ...headers },
  })
}

function bindRequest(code: string) {
  return request('/api/ssh/pair', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ code }),
  })
}

function pollRequest(code: string, secret: string) {
  return request('/api/ssh/pair/poll', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ code, secret }),
  })
}

beforeEach(() => {
  process.env.SSH_PAIRING_SECRET = startSecret
  process.env.SSH_CHAT_JWT_SECRET = tokenSecret
  vi.mocked(createPairing).mockReset().mockResolvedValue(true)
  vi.mocked(bindPairingForUser).mockReset().mockResolvedValue('linked')
  vi.mocked(pollPairing).mockReset().mockResolvedValue({ status: 'pending' })
})

afterEach(() => {
  if (originalStart === undefined) delete process.env.SSH_PAIRING_SECRET
  else process.env.SSH_PAIRING_SECRET = originalStart
  if (originalToken === undefined) delete process.env.SSH_CHAT_JWT_SECRET
  else process.env.SSH_CHAT_JWT_SECRET = originalToken
})

describe('ssh pairing routes', () => {
  it('rejects a start without the pairing secret', async () => {
    expect((await startRequest({ authorization: 'Bearer wrong' })).status).toBe(401)
    expect((await request('/api/ssh/pair/start', { method: 'POST' })).status).toBe(401)
  })

  it('reports unavailable when the start secret is not configured', async () => {
    delete process.env.SSH_PAIRING_SECRET
    expect((await startRequest()).status).toBe(503)
  })

  it('disables every pairing endpoint when the token secret is missing', async () => {
    delete process.env.SSH_CHAT_JWT_SECRET
    expect((await startRequest()).status).toBe(503)
    expect((await bindRequest('ABCD-EFGH')).status).toBe(503)
    expect((await pollRequest('ABCD-EFGH', 'pairing-secret')).status).toBe(503)
  })

  it('creates a pairing and returns a formatted code', async () => {
    const response = await startRequest()
    expect(response.status).toBe(201)
    const body = await response.json()
    expect(body.code).toBe('ABCD-EFGH')
    expect(body.secret).toBe('pairing-secret')
    expect(typeof body.expiresAt).toBe('string')
  })

  it('maps every bind result to its HTTP status', async () => {
    const cases: Array<[string, number]> = [
      ['linked', 200],
      ['not_found', 404],
      ['expired', 410],
      ['conflict', 409],
      ['locked', 429],
    ]
    for (const [result, status] of cases) {
      vi.mocked(bindPairingForUser).mockResolvedValueOnce(result as never)
      expect((await bindRequest('ABCD-EFGH')).status).toBe(status)
    }
  })

  it('polls pending, linked, bad secret, and expired states', async () => {
    expect((await pollRequest('ABCD-EFGH', 'pairing-secret')).status).toBe(200)

    vi.mocked(pollPairing).mockResolvedValueOnce({
      status: 'linked',
      authUserId: 'auth-user-1',
    })
    const linked = await pollRequest('ABCD-EFGH', 'pairing-secret')
    expect(linked.status).toBe(200)
    const body = await linked.json()
    expect(body.status).toBe('linked')
    await expect(verifySshChatToken(body.token)).resolves.toEqual({
      authUserId: 'auth-user-1',
    })

    vi.mocked(pollPairing).mockResolvedValueOnce('bad_secret')
    expect((await pollRequest('ABCD-EFGH', 'wrong')).status).toBe(404)

    vi.mocked(pollPairing).mockResolvedValueOnce('expired')
    expect((await pollRequest('ABCD-EFGH', 'pairing-secret')).status).toBe(410)
  })
})
