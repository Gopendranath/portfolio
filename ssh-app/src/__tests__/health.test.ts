import { describe, expect, it } from 'vitest'
import { createHealthServer } from '../health.ts'

describe('health server', () => {
  it('serves /healthz and 404s elsewhere', async () => {
    const server = createHealthServer({
      host: '127.0.0.1',
      port: 0,
      getSnapshot: () => ({ sessions: 2, uptime: 5, version: 'test' }),
    })
    await server.listen()
    const address = server.address()
    const base = `http://127.0.0.1:${address.port}`

    const ok = await fetch(`${base}/healthz`)
    expect(ok.status).toBe(200)
    expect(await ok.json()).toEqual({ ok: true, sessions: 2, uptime: 5, version: 'test' })

    expect((await fetch(`${base}/nope`)).status).toBe(404)
    await server.close()
  })
})
