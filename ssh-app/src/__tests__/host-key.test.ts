import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import ssh2 from 'ssh2'
import { afterEach, describe, expect, it } from 'vitest'
import { fingerprintOfPem, loadHostKey } from '../host-key.ts'

const { utils } = ssh2

const dirs: string[] = []

async function tempDir() {
  const dir = await mkdtemp(join(tmpdir(), 'ssh-app-key-'))
  dirs.push(dir)
  return dir
}

afterEach(async () => {
  await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })))
})

describe('host keys', () => {
  it('generates and reloads a stable ed25519 key', async () => {
    const dir = await tempDir()
    const path = join(dir, 'host.key')
    const first = await loadHostKey({ hostKeyPath: path })
    const second = await loadHostKey({ hostKeyPath: path })

    expect(first.source).toBe('generated')
    expect(second.source).toBe('file')
    expect(second.pem).toBe(first.pem)
    expect(first.fingerprint).toMatch(/^SHA256:[A-Za-z0-9+/]+$/)
    expect((await readFile(path, 'utf8')).startsWith('-----BEGIN OPENSSH PRIVATE KEY-----')).toBe(
      true,
    )
  })

  it('accepts a base64 PEM', async () => {
    const { private: pem } = utils.generateKeyPairSync('ed25519')
    const loaded = await loadHostKey({
      hostKeyBase64: Buffer.from(pem).toString('base64'),
      hostKeyPath: join(await tempDir(), 'unused.key'),
    })

    expect(loaded.source).toBe('env-b64')
    expect(loaded.fingerprint).toBe(fingerprintOfPem(pem))
  })

  it('rejects an invalid key', async () => {
    await expect(
      loadHostKey({ hostKeyPem: 'not a key', hostKeyPath: join(await tempDir(), 'unused.key') }),
    ).rejects.toThrow(/host key/i)
  })
})
