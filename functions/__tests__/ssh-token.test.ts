// @vitest-environment node
import { SignJWT } from 'jose'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { formatSshPairCode, normalizeSshPairCode } from '../../src/lib/ssh-pair/code'
import { signSshChatToken, sshTokenConfigured, verifySshChatToken } from '../chat/ssh-token'

const secret = 'test-ssh-chat-secret-0123456789abcdef'
const originalSecret = process.env.SSH_CHAT_JWT_SECRET

function setSecret(value: string | undefined): void {
  if (value === undefined) {
    delete process.env.SSH_CHAT_JWT_SECRET
  } else {
    process.env.SSH_CHAT_JWT_SECRET = value
  }
}

afterEach(() => {
  setSecret(originalSecret)
})

describe('ssh pairing codes', () => {
  it('normalizes a typed code and formats it for display', () => {
    expect(normalizeSshPairCode('abcd-efgh')).toBe('ABCDEFGH')
    expect(normalizeSshPairCode('abcd efgh')).toBe('ABCDEFGH')
    expect(formatSshPairCode('ABCDEFGH')).toBe('ABCD-EFGH')
  })

  it('rejects characters outside the code alphabet', () => {
    expect(normalizeSshPairCode('ABCD-EFG1')).toBeNull()
    expect(normalizeSshPairCode('ABCD-EFG')).toBeNull()
    expect(normalizeSshPairCode('')).toBeNull()
  })
})

describe('ssh chat tokens', () => {
  beforeEach(() => {
    setSecret(secret)
  })

  it('signs and verifies a token for a Neon auth user', async () => {
    const signed = await signSshChatToken('auth-user-1')

    await expect(verifySshChatToken(signed.token)).resolves.toEqual({
      authUserId: 'auth-user-1',
    })
  })

  it('rejects a token with the wrong audience', async () => {
    const token = await new SignJWT({})
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuer('portfolio-chat')
      .setAudience('wrong-audience')
      .setSubject('auth-user-1')
      .setExpirationTime('20m')
      .sign(new TextEncoder().encode(secret))

    await expect(verifySshChatToken(token)).resolves.toBeNull()
  })

  it('rejects a token with the wrong issuer', async () => {
    const token = await new SignJWT({})
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuer('someone-else')
      .setAudience('portfolio-ssh')
      .setSubject('auth-user-1')
      .setExpirationTime('20m')
      .sign(new TextEncoder().encode(secret))

    await expect(verifySshChatToken(token)).resolves.toBeNull()
  })

  it('rejects a token signed with another secret', async () => {
    const token = await new SignJWT({})
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuer('portfolio-chat')
      .setAudience('portfolio-ssh')
      .setSubject('auth-user-1')
      .setExpirationTime('20m')
      .sign(new TextEncoder().encode('another-secret-0123456789abcdefghij'))

    await expect(verifySshChatToken(token)).resolves.toBeNull()
  })

  it('rejects an expired token', async () => {
    const old = new Date(Date.now() - 25 * 60 * 1000)
    const signed = await signSshChatToken('auth-user-1', old)

    await expect(verifySshChatToken(signed.token)).resolves.toBeNull()
  })

  it('reports an unconfigured secret and refuses verification', async () => {
    setSecret(undefined)

    expect(sshTokenConfigured()).toBe(false)
    await expect(verifySshChatToken('not-a-token')).resolves.toBeNull()
  })

  it('rejects a secret that is too short', async () => {
    setSecret('short')
    await expect(signSshChatToken('auth-user-1')).rejects.toThrow()
  })
})
