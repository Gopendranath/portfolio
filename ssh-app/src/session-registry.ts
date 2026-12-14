import { randomUUID } from 'node:crypto'

export interface SessionRegistryOptions {
  readonly maxSessions: number
  readonly maxSessionsPerIp: number
}

export type AcquireResult =
  | { readonly ok: true; readonly id: string }
  | { readonly ok: false; readonly reason: 'global' | 'per-ip' }

export class SessionRegistry {
  readonly #maxSessions: number
  readonly #maxSessionsPerIp: number
  readonly #sessions = new Map<string, string>()
  readonly #perIp = new Map<string, number>()

  constructor(options: SessionRegistryOptions) {
    this.#maxSessions = options.maxSessions
    this.#maxSessionsPerIp = options.maxSessionsPerIp
  }

  get activeCount(): number {
    return this.#sessions.size
  }

  getCountForIp(ip: string): number {
    return this.#perIp.get(ip) ?? 0
  }

  acquire(ip: string): AcquireResult {
    if (this.#sessions.size >= this.#maxSessions) {
      return { ok: false, reason: 'global' }
    }
    if (this.getCountForIp(ip) >= this.#maxSessionsPerIp) {
      return { ok: false, reason: 'per-ip' }
    }

    const id = randomUUID().slice(0, 8)
    this.#sessions.set(id, ip)
    this.#perIp.set(ip, this.getCountForIp(ip) + 1)
    return { ok: true, id }
  }

  release(id: string): void {
    const ip = this.#sessions.get(id)
    if (ip === undefined) {
      return
    }

    this.#sessions.delete(id)
    const count = this.getCountForIp(ip) - 1
    if (count <= 0) {
      this.#perIp.delete(ip)
    } else {
      this.#perIp.set(ip, count)
    }
  }
}
