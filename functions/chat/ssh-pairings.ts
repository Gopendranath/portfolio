import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto'
import type { Pool } from 'pg'
import {
  formatSshPairCode,
  normalizeSshPairCode,
  SSH_PAIR_CODE_ALPHABET,
  SSH_PAIR_CODE_LENGTH,
} from '../../src/lib/ssh-pair/code'
import { withTransaction } from './db'

export const SSH_PAIRING_TTL_MS = 10 * 60 * 1000
export const SSH_PAIRING_MAX_ATTEMPTS = 5

interface PairingRow {
  code: string
  secret_hash: string
  auth_user_id: string | null
  attempts: number
  expires_at: Date
}

export type BindPairingResult = 'linked' | 'not_found' | 'expired' | 'conflict' | 'locked'
export type PollPairingResult =
  | { status: 'pending' }
  | { status: 'linked'; authUserId: string }
  | 'not_found'
  | 'expired'
  | 'bad_secret'

export function generatePairingCode(): string {
  let code = ''
  for (let index = 0; index < SSH_PAIR_CODE_LENGTH; index += 1) {
    code += SSH_PAIR_CODE_ALPHABET[randomInt(0, SSH_PAIR_CODE_ALPHABET.length)]
  }
  return code
}

export function generatePairingSecret(): string {
  return randomBytes(32).toString('base64url')
}

export function hashPairingSecret(secret: string): string {
  return createHash('sha256').update(secret).digest('hex')
}

export function displayPairingCode(code: string): string {
  return formatSshPairCode(code)
}

export async function createPairing(
  pool: Pool,
  input: { code: string; secretHash: string; expiresAt: Date },
): Promise<boolean> {
  const { rowCount } = await pool.query(
    `insert into ssh_pairings (code, secret_hash, expires_at)
     values ($1, $2, $3)
     on conflict (code) do nothing`,
    [input.code, input.secretHash, input.expiresAt],
  )
  return rowCount === 1
}

export async function cleanupExpiredPairings(pool: Pool, now: Date = new Date()): Promise<void> {
  await pool.query('delete from ssh_pairings where expires_at <= $1', [now])
}

export async function bindPairingForUser(
  pool: Pool,
  authUserId: string,
  inputCode: string,
  now: Date = new Date(),
): Promise<BindPairingResult> {
  const code = normalizeSshPairCode(inputCode)
  if (!code) {
    return 'not_found'
  }

  return withTransaction(pool, async (client) => {
    const { rows } = await client.query<PairingRow>(
      `select code, secret_hash, auth_user_id, attempts, expires_at
         from ssh_pairings
        where code = $1
        for update`,
      [code],
    )
    const row = rows[0]
    if (!row) {
      return 'not_found'
    }
    if (row.expires_at.getTime() <= now.getTime()) {
      await client.query('delete from ssh_pairings where code = $1', [code])
      return 'expired'
    }
    if (row.auth_user_id === authUserId) {
      return 'linked'
    }
    if (row.auth_user_id !== null) {
      await client.query('update ssh_pairings set attempts = attempts + 1 where code = $1', [code])
      return 'conflict'
    }
    if (row.attempts >= SSH_PAIRING_MAX_ATTEMPTS) {
      return 'locked'
    }

    await client.query(
      `update ssh_pairings
          set auth_user_id = $2, attempts = attempts + 1
        where code = $1`,
      [code, authUserId],
    )
    return 'linked'
  })
}

export async function pollPairing(
  pool: Pool,
  inputCode: string,
  secret: string,
  now: Date = new Date(),
): Promise<PollPairingResult> {
  const code = normalizeSshPairCode(inputCode)
  if (!code) {
    return 'not_found'
  }

  const { rows } = await pool.query<PairingRow>(
    `select code, secret_hash, auth_user_id, attempts, expires_at
       from ssh_pairings
      where code = $1`,
    [code],
  )
  const row = rows[0]
  if (!row) {
    return 'not_found'
  }
  if (row.expires_at.getTime() <= now.getTime()) {
    await pool.query('delete from ssh_pairings where code = $1', [code])
    return 'expired'
  }
  if (row.attempts >= SSH_PAIRING_MAX_ATTEMPTS) {
    return 'bad_secret'
  }

  const expected = Buffer.from(row.secret_hash, 'hex')
  const actual = Buffer.from(hashPairingSecret(secret), 'hex')
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    await pool.query('update ssh_pairings set attempts = attempts + 1 where code = $1', [code])
    return 'bad_secret'
  }

  return row.auth_user_id === null
    ? { status: 'pending' }
    : { status: 'linked', authUserId: row.auth_user_id }
}
