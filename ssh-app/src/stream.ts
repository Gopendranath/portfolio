import type { Duplex } from 'node:stream'

export interface PtySize {
  readonly cols: number
  readonly rows: number
}

export interface PtyStream extends Duplex {
  isTTY: true
  columns: number
  rows: number
  setRawMode(enabled: boolean): void
  ref(): void
  unref(): void
  resize(cols: number, rows: number): void
  exit?(code?: number): void
}

function dimension(value: number, fallback: number): number {
  return Number.isFinite(value) && value >= 1 ? Math.floor(value) : fallback
}

export function createPtyStream(
  channel: Duplex,
  size: PtySize,
  onActivity?: () => void,
): PtyStream {
  const stream = channel as PtyStream
  stream.isTTY = true
  stream.columns = dimension(size.cols, 80)
  stream.rows = dimension(size.rows, 24)
  stream.setRawMode = () => {}
  stream.ref = () => {}
  stream.unref = () => {}
  stream.resize = (cols, rows) => {
    stream.columns = dimension(cols, 80)
    stream.rows = dimension(rows, 24)
    stream.emit('resize')
  }

  if (onActivity) {
    const read = stream.read.bind(stream)
    stream.read = ((readSize?: number) => {
      const chunk = read(readSize)
      if (chunk !== null && chunk !== undefined) {
        onActivity()
      }
      return chunk
    }) as typeof stream.read
  }

  return stream
}
