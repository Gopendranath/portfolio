import { timingSafeEqual } from 'node:crypto'
import { Hono } from 'hono'
import { z } from 'zod'
import { formatSshPairCode, normalizeSshPairCode } from '../../src/lib/ssh-pair/code'
import { getPool } from '../chat/db'
import { ApiError } from '../chat/errors'
import {
  bindPairingForUser,
  cleanupExpiredPairings,
  createPairing,
  generatePairingCode,
  generatePairingSecret,
  hashPairingSecret,
  pollPairing,
  SSH_PAIRING_TTL_MS,
} from '../chat/ssh-pairings'
import { signSshChatToken, sshTokenConfigured } from '../chat/ssh-token'
import { parseBody } from '../chat/validation'
import { requireAppUser } from '../http/app-user'

const codeSchema = z.string().transform((value, context) => {
  const code = normalizeSshPairCode(value)
  if (!code) {
    context.addIssue({ code: 'custom', message: 'Invalid pairing code' })
    return z.NEVER
  }
  return code
})

const bindSchema = z.object({ code: codeSchema })
const pollSchema = z.object({
  code: codeSchema,
  secret: z.string().min(1).max(256),
})

function assertSshChatConfigured(): void {
  if (!sshTokenConfigured()) {
    throw new ApiError('INTERNAL', 'SSH chat is not configured', 503)
  }
}

function authorizedStart(request: Request): boolean {
  const secret = process.env.SSH_PAIRING_SECRET?.trim()
  if (!secret) {
    throw new ApiError('INTERNAL', 'SSH pairing is not configured', 503)
  }

  const header = request.headers.get('authorization') ?? ''
  const token = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : ''
  const expected = Buffer.from(secret)
  const actual = Buffer.from(token)
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}

function bindError(result: string): ApiError {
  switch (result) {
    case 'not_found':
      return new ApiError('NOT_FOUND', 'Pairing code not found')
    case 'expired':
      return new ApiError('EXPIRED', 'Pairing code expired')
    case 'conflict':
      return new ApiError('CONFLICT', 'This pairing code is already linked to another account')
    case 'locked':
      return new ApiError('RATE_LIMITED', 'Too many attempts. Start a new pairing.')
    default:
      return new ApiError('INTERNAL', 'Pairing failed')
  }
}

export const sshPairRouter = new Hono()
  .post('/api/ssh/pair/start', async (context) => {
    assertSshChatConfigured()
    if (!authorizedStart(context.req.raw)) {
      throw new ApiError('UNAUTHORIZED', 'Missing or invalid pairing start secret')
    }

    const pool = getPool()
    await cleanupExpiredPairings(pool)
    const expiresAt = new Date(Date.now() + SSH_PAIRING_TTL_MS)

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const code = generatePairingCode()
      const secret = generatePairingSecret()
      const created = await createPairing(pool, {
        code,
        secretHash: hashPairingSecret(secret),
        expiresAt,
      })
      if (created) {
        return context.json(
          { code: formatSshPairCode(code), secret, expiresAt: expiresAt.toISOString() },
          201,
        )
      }
    }

    throw new ApiError('INTERNAL', 'Could not create a pairing')
  })
  .post('/api/ssh/pair', async (context) => {
    assertSshChatConfigured()
    const { pool, app, input } = await requireAppUser(context, () =>
      parseBody(bindSchema, context.req.raw),
    )
    const result = await bindPairingForUser(pool, app.user.authUserId, input.code)
    if (result !== 'linked') {
      throw bindError(result)
    }
    return context.json({ ok: true })
  })
  .post('/api/ssh/pair/poll', async (context) => {
    assertSshChatConfigured()
    const input = await parseBody(pollSchema, context.req.raw)
    const result = await pollPairing(getPool(), input.code, input.secret)

    if (result === 'not_found' || result === 'bad_secret') {
      throw new ApiError('NOT_FOUND', 'Pairing code not found')
    }
    if (result === 'expired') {
      throw new ApiError('EXPIRED', 'Pairing code expired')
    }
    if (result.status === 'pending') {
      return context.json({ status: 'pending' })
    }

    try {
      const signed = await signSshChatToken(result.authUserId)
      return context.json({
        status: 'linked',
        token: signed.token,
        expiresAt: signed.expiresAt.toISOString(),
      })
    } catch {
      throw new ApiError('INTERNAL', 'SSH chat is not configured', 503)
    }
  })
