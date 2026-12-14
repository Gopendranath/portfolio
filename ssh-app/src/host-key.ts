import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import ssh2 from 'ssh2'

const { utils } = ssh2

export type HostKeySource = 'env-b64' | 'env-pem' | 'file' | 'generated'

export interface LoadedHostKey {
  readonly pem: string
  readonly fingerprint: string
  readonly source: HostKeySource
}

export interface HostKeyOptions {
  readonly hostKeyBase64?: string | undefined
  readonly hostKeyPem?: string | undefined
  readonly hostKeyPath: string
}

const ED25519 = 'ssh-ed25519'

export function fingerprintOfPem(pem: string): string {
  const key = utils.parseKey(pem)
  if (key instanceof Error) {
    throw new Error(`Invalid host key: ${key.message}`)
  }
  if (key.type !== ED25519) {
    throw new Error(`Host key must be ${ED25519}, got ${key.type}`)
  }

  const digest = createHash('sha256').update(key.getPublicSSH()).digest('base64')
  return `SHA256:${digest.replace(/=+$/, '')}`
}

async function generateHostKey(path: string): Promise<LoadedHostKey> {
  const { private: pem } = utils.generateKeyPairSync('ed25519')
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, pem, { mode: 0o600 })
  return { pem, fingerprint: fingerprintOfPem(pem), source: 'generated' }
}

export async function loadHostKey(options: HostKeyOptions): Promise<LoadedHostKey> {
  if (options.hostKeyBase64) {
    const pem = Buffer.from(options.hostKeyBase64, 'base64').toString('utf8')
    return { pem, fingerprint: fingerprintOfPem(pem), source: 'env-b64' }
  }

  if (options.hostKeyPem) {
    return {
      pem: options.hostKeyPem,
      fingerprint: fingerprintOfPem(options.hostKeyPem),
      source: 'env-pem',
    }
  }

  try {
    const pem = await readFile(options.hostKeyPath, 'utf8')
    return { pem, fingerprint: fingerprintOfPem(pem), source: 'file' }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      throw error
    }
    return generateHostKey(options.hostKeyPath)
  }
}
