import { describe, expect, it, vi } from 'vitest'
import type { WebSocket } from 'ws'
import { WebSocketStream } from '../web-stream.ts'

function fakeSocket(): { socket: WebSocket; sent: string[]; close: ReturnType<typeof vi.fn> } {
  const sent: string[] = []
  const close = vi.fn()
  const socket = {
    readyState: 1,
    send(data: string, callback?: (error?: Error | null) => void) {
      sent.push(data)
      callback?.(null)
    },
    close,
  } as unknown as WebSocket
  return { socket, sent, close }
}

describe('WebSocketStream', () => {
  it('writes rendered output to the socket', async () => {
    const { socket, sent } = fakeSocket()
    const stream = new WebSocketStream({ socket, columns: 100, rows: 30 })

    await new Promise<void>((resolve) => stream.write('hello', () => resolve()))

    expect(sent).toEqual(['hello'])
    expect(stream.columns).toBe(100)
    expect(stream.rows).toBe(30)
  })

  it('turns bare line feeds into carriage return pairs', async () => {
    const { socket, sent } = fakeSocket()
    const stream = new WebSocketStream({ socket, columns: 80, rows: 24 })

    await new Promise<void>((resolve) => stream.write('a\nb\r\nc', () => resolve()))

    expect(sent).toEqual(['a\r\nb\r\nc'])
  })

  it('pushes browser input back into the readable side', () => {
    const { socket } = fakeSocket()
    const stream = new WebSocketStream({ socket, columns: 80, rows: 24 })

    stream.pushInput('abc')

    expect(stream.read()?.toString()).toBe('abc')
  })

  it('updates dimensions and emits resize', () => {
    const { socket } = fakeSocket()
    const stream = new WebSocketStream({ socket, columns: 80, rows: 24 })
    const listener = vi.fn()
    stream.on('resize', listener)

    stream.resize(120, 40)

    expect(stream.columns).toBe(120)
    expect(stream.rows).toBe(40)
    expect(listener).toHaveBeenCalledOnce()
  })

  it('clamps invalid dimensions to defaults', () => {
    const { socket } = fakeSocket()
    const stream = new WebSocketStream({ socket, columns: 0, rows: Number.NaN })

    expect(stream.columns).toBe(80)
    expect(stream.rows).toBe(24)
  })
})
