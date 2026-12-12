// @vitest-environment node
import { createHash, randomInt } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { Pool } from 'pg'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { bindPairingForUser, createPairing, pollPairing } from '../chat/ssh-pairings'

const hasDatabase = Boolean(process.env.TEST_DATABASE_URL)
const pool = hasDatabase
  ? new Pool({ connectionString: process.env.TEST_DATABASE_URL, max: 2 })
  : null
const alphabet = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'
const usedCodes = new Set<string>()

function requirePool(): Pool {
  if (!pool) {
    throw new Error('TEST_DATABASE_URL is required for this test')
  }
  return pool
}

function code(): string {
  let value = ''
  for (let index = 0; index < 8; index += 1) {
    value += alphabet[randomInt(0, alphabet.length)]
  }
  usedCodes.add(value)
  return value
}

function secretHash(value: string): string {
  return createHash('sha256').update(value).digest('hex')
}

describe.skipIf(!hasDatabase)('ssh pairings', () => {
  beforeAll(async () => {
    const migration = readFileSync(
      new URL('../../db/migrations/005_ssh_pairings.sql', import.meta.url),
      'utf8',
    )
    await requirePool().query(migration)
  })

  afterEach(async () => {
    if (usedCodes.size === 0) {
      return
    }
    await requirePool().query('delete from ssh_pairings where code = any($1)', [[...usedCodes]])
    usedCodes.clear()
  })

  afterAll(async () => {
    await pool?.end()
  })

  it('polls a fresh pairing as pending and links it', async () => {
    const pairingCode = code()
    const pairingSecret = 'pairing-secret-value'
    await createPairing(requirePool(), {
      code: pairingCode,
      secretHash: secretHash(pairingSecret),
      expiresAt: new Date(Date.now() + 60_000),
    })

    await expect(pollPairing(requirePool(), pairingCode, pairingSecret)).resolves.toEqual({
      status: 'pending',
    })

    await expect(bindPairingForUser(requirePool(), 'auth-user-1', pairingCode)).resolves.toBe(
      'linked',
    )

    await expect(pollPairing(requirePool(), pairingCode, pairingSecret)).resolves.toEqual({
      status: 'linked',
      authUserId: 'auth-user-1',
    })
  })

  it('is idempotent for the same user and rejects another user', async () => {
    const pairingCode = code()
    const pairingSecret = 'pairing-secret-value'
    await createPairing(requirePool(), {
      code: pairingCode,
      secretHash: secretHash(pairingSecret),
      expiresAt: new Date(Date.now() + 60_000),
    })

    await expect(bindPairingForUser(requirePool(), 'auth-user-1', pairingCode)).resolves.toBe(
      'linked',
    )
    await expect(bindPairingForUser(requirePool(), 'auth-user-1', pairingCode)).resolves.toBe(
      'linked',
    )
    await expect(bindPairingForUser(requirePool(), 'auth-user-2', pairingCode)).resolves.toBe(
      'conflict',
    )
  })

  it('rejects a wrong pairing secret', async () => {
    const pairingCode = code()
    await createPairing(requirePool(), {
      code: pairingCode,
      secretHash: secretHash('correct-secret'),
      expiresAt: new Date(Date.now() + 60_000),
    })

    await expect(pollPairing(requirePool(), pairingCode, 'wrong-secret')).resolves.toBe(
      'bad_secret',
    )
  })

  it('locks a pairing after repeated bad secrets', async () => {
    const pairingCode = code()
    await createPairing(requirePool(), {
      code: pairingCode,
      secretHash: secretHash('correct-secret'),
      expiresAt: new Date(Date.now() + 60_000),
    })

    for (let attempt = 0; attempt < 5; attempt += 1) {
      await expect(pollPairing(requirePool(), pairingCode, 'wrong-secret')).resolves.toBe(
        'bad_secret',
      )
    }
    await expect(bindPairingForUser(requirePool(), 'auth-user-1', pairingCode)).resolves.toBe(
      'locked',
    )
  })

  it('reports expired and missing codes', async () => {
    const pollCode = code()
    const bindCode = code()
    for (const pairingCode of [pollCode, bindCode]) {
      await createPairing(requirePool(), {
        code: pairingCode,
        secretHash: secretHash('pairing-secret-value'),
        expiresAt: new Date(Date.now() - 1_000),
      })
    }

    await expect(pollPairing(requirePool(), pollCode, 'pairing-secret-value')).resolves.toBe(
      'expired',
    )
    await expect(bindPairingForUser(requirePool(), 'auth-user-1', bindCode)).resolves.toBe(
      'expired',
    )
    await expect(pollPairing(requirePool(), code(), 'pairing-secret-value')).resolves.toBe(
      'not_found',
    )
  })
})
