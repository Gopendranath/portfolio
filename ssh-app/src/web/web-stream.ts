import { Duplex } from 'node:stream'
import type { WebSocket } from 'ws'
import { addCarriageReturns, type PtyStream } from '../stream.ts'

const OPEN = 1

export interface WebSocketStreamOptions {
  readonly socket: WebSocket
  readonly columns: number
  readonly rows: number
}

function dimension(value: number, fallback: number): number {
  return Number.isFinite(value) && value >= 1 ? Math.floor(value) : fallback
}

/**
 * Presents a browser WebSocket as the TTY-shaped duplex Ink expects.
 * Output frames go to the socket; socket input is pushed back as terminal keys.
 */
export class WebSocketStream extends Duplex implements PtyStream {
  isTTY: true = true
  columns: number
  rows: number
  readonly #socket: WebSocket

  constructor(options: WebSocketStreamOptions) {
    super()
    this.#socket = options.socket
    this.columns = dimension(options.columns, 80)
    this.rows = dimension(options.rows, 24)
    // xterm.js is not a TTY: it does not turn LF into CRLF, so every line
    // would drift right without this.
    addCarriageReturns(this)
  }

  override _read(): void {}

  override _write(
    chunk: unknown,
    _encoding: BufferEncoding,
    callback: (error?: Error | null) => void,
  ): void {
    if (this.#socket.readyState !== OPEN) {
      callback()
      return
    }
    const text = typeof chunk === 'string' ? chunk : String(chunk)
    this.#socket.send(text, (error) => callback(error ?? null))
  }

  override _final(callback: (error?: Error | null) => void): void {
    if (this.#socket.readyState === OPEN) {
      this.#socket.close(1000)
    }
    callback()
  }

  setRawMode(_enabled: boolean): void {}

  ref(): void {}

  unref(): void {}

  resize(cols: number, rows: number): void {
    this.columns = dimension(cols, 80)
    this.rows = dimension(rows, 24)
    this.emit('resize')
  }

  pushInput(text: string): void {
    if (text) {
      this.push(Buffer.from(text, 'utf8'))
    }
  }
}
