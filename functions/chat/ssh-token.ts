import { jwtVerify, SignJWT } from 'jose'

export const SSH_TOKEN_ISSUER = 'portfolio-chat'
export const SSH_TOKEN_AUDIENCE = 'portfolio-ssh'
export const SSH_TOKEN_TTL_MS = 20 * 60 * 1000

function readSecret(env: NodeJS.ProcessEnv): string | null {
  const secret = env.SSH_CHAT_JWT_SECRET?.trim()
  return secret !== undefined && secret.length >= 32 ? secret : null
}

export function sshTokenConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return readSecret(env) !== null
}

export async function signSshChatToken(
  authUserId: string,
  now: Date = new Date(),
): Promise<{ token: string; expiresAt: Date }> {
  const secret = readSecret(process.env)
  if (!secret) {
    throw new Error('SSH_CHAT_JWT_SECRET must be at least 32 characters')
  }

  const expiresAt = new Date(now.getTime() + SSH_TOKEN_TTL_MS)
  const token = await new SignJWT({})
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuer(SSH_TOKEN_ISSUER)
    .setAudience(SSH_TOKEN_AUDIENCE)
    .setSubject(authUserId)
    .setIssuedAt(Math.floor(now.getTime() / 1000))
    .setExpirationTime(Math.floor(expiresAt.getTime() / 1000))
    .sign(new TextEncoder().encode(secret))

  return { token, expiresAt }
}

export async function verifySshChatToken(
  token: string,
  now: Date = new Date(),
): Promise<{ authUserId: string } | null> {
  const secret = readSecret(process.env)
  if (!secret) {
    return null
  }

  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(secret), {
      issuer: SSH_TOKEN_ISSUER,
      audience: SSH_TOKEN_AUDIENCE,
      algorithms: ['HS256'],
      currentDate: now,
    })

    return typeof payload.sub === 'string' && payload.sub ? { authUserId: payload.sub } : null
  } catch {
    return null
  }
}
