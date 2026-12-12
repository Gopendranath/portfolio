import { describe, expect, it, vi } from 'vitest'
import {
  PairingError,
  type PairingOptions,
  pollPairing,
  startPairing,
  waitForPairing,
} from '../auth.ts'

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

const start = {
  code: 'ABCD-EFGH',
  secret: 'pairing-secret',
  expiresAt: new Date(Date.now() + 60_000).toISOString(),
  pairUrl: 'https://example.com/ssh',
}

function options(fetchImpl: typeof fetch, pollMs?: number): PairingOptions {
  return {
    apiUrl: 'http://localhost:8787',
    pairUrl: 'https://example.com/ssh',
    pairingSecret: 'start-secret',
    fetchImpl,
    pollMs,
  }
}

describe('startPairing', () => {
  it('authorizes the start and returns the pairing', async () => {
    const fetchImpl = vi.fn(async () => json(start, 201))
    const result = await startPairing(options(fetchImpl))

    expect(result).toEqual({ ...start, pairUrl: 'https://example.com/ssh' })
    expect(fetchImpl).toHaveBeenCalledWith(
      'http://localhost:8787/api/ssh/pair/start',
      expect.objectContaining({
        method: 'POST',
        headers: { authorization: 'Bearer start-secret' },
      }),
    )
  })

  it('maps an unavailable pairing service to CHAT_UNAVAILABLE', async () => {
    const fetchImpl = vi.fn(async () =>
      json({ error: { code: 'INTERNAL', message: 'SSH pairing is not configured' } }, 503),
    )

    await expect(startPairing(options(fetchImpl))).rejects.toMatchObject({
      name: 'PairingError',
      code: 'CHAT_UNAVAILABLE',
      status: 503,
    })
  })
})

describe('pollPairing and waitForPairing', () => {
  it('polls with the code and secret', async () => {
    const fetchImpl = vi.fn(async () => json({ status: 'pending' }))
    await pollPairing(start, options(fetchImpl))

    expect(fetchImpl).toHaveBeenCalledWith(
      'http://localhost:8787/api/ssh/pair/poll',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ code: 'ABCDEFGH', secret: start.secret }),
      }),
    )
  })

  it('keeps polling until the pairing is linked', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(json({ status: 'pending' }))
      .mockResolvedValueOnce(
        json({ status: 'linked', token: 'chat-token', expiresAt: start.expiresAt }),
      )

    const result = await waitForPairing(start, options(fetchImpl, 1))

    expect(result).toEqual({ token: 'chat-token', expiresAt: start.expiresAt })
    expect(fetchImpl).toHaveBeenCalledTimes(2)
  })

  it('stops on abort', async () => {
    const controller = new AbortController()
    controller.abort()
    const fetchImpl = vi.fn(async () => json({ status: 'pending' }))

    await expect(
      waitForPairing(start, options(fetchImpl, 1), controller.signal),
    ).rejects.toMatchObject({ name: 'AbortError' })
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('reports expired codes instead of polling forever', async () => {
    const expired = { ...start, expiresAt: new Date(Date.now() - 1_000).toISOString() }
    const fetchImpl = vi.fn(async () => json({ status: 'pending' }))

    await expect(waitForPairing(expired, options(fetchImpl, 1))).rejects.toBeInstanceOf(
      PairingError,
    )
    expect(fetchImpl).not.toHaveBeenCalled()
  })
})
