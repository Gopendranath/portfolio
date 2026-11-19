import { createServer } from 'node:http'

export interface HealthSnapshot {
  readonly sessions: number
  readonly uptime: number
  readonly version: string
}

export interface HealthServerOptions {
  readonly host: string
  readonly port: number
  readonly getSnapshot: () => HealthSnapshot
}

export interface HealthServer {
  listen(): Promise<void>
  close(): Promise<void>
  address(): { port: number }
}

export function createHealthServer(options: HealthServerOptions): HealthServer {
  let listening = false

  const server = createServer((request, response) => {
    if (request.method === 'GET' && request.url === '/healthz') {
      response.writeHead(200, { 'content-type': 'application/json' })
      response.end(JSON.stringify({ ok: true, ...options.getSnapshot() }))
      return
    }

    response.writeHead(404, { 'content-type': 'text/plain' })
    response.end('not found')
  })

  return {
    async listen() {
      await new Promise<void>((resolve, reject) => {
        const onError = (error: Error): void => {
          server.off('listening', onListening)
          reject(error)
        }
        const onListening = (): void => {
          server.off('error', onError)
          resolve()
        }
        server.once('error', onError)
        server.once('listening', onListening)
        server.listen(options.port, options.host)
      })
      listening = true
    },
    async close() {
      if (!listening) {
        return
      }
      listening = false
      await new Promise<void>((resolve, reject) => {
        server.close((error) => {
          if (error) {
            reject(error)
          } else {
            resolve()
          }
        })
      })
    },
    address() {
      const address = server.address()
      if (address === null || typeof address === 'string') {
        throw new Error('health server is not listening')
      }
      return { port: address.port }
    },
  }
}
