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

/**
 * SSH channels are not backed by an OS pseudo-terminal, so the terminal driver
 * never turns LF into CRLF. Ink writes LF line endings and expects a real TTY
 * to do that translation; without it every frame drifts right by one column
 * per line. Convert here, once, for everything written to the channel.
 */
export function addCarriageReturns(stream: PtyStream): void {
  const write = stream.write.bind(stream)
  let previousWasCarriageReturn = false

  stream.write = ((chunk: unknown, encodingOrCallback?: unknown, callback?: unknown) => {
    const done =
      typeof encodingOrCallback === 'function'
        ? encodingOrCallback
        : typeof callback === 'function'
          ? callback
          : undefined

    if (typeof chunk !== 'string') {
      if (typeof encodingOrCallback === 'string') {
        return write(
          chunk as Parameters<typeof write>[0],
          encodingOrCallback as BufferEncoding,
          done as (error?: Error | null) => void,
        )
      }
      return write(chunk as Parameters<typeof write>[0], done as (error?: Error | null) => void)
    }

    let output = ''
    for (const character of chunk) {
      if (character === '\n' && !previousWasCarriageReturn) {
        output += '\r'
      }
      output += character
      previousWasCarriageReturn = character === '\r'
    }

    return write(output, done as (error?: Error | null) => void)
  }) as typeof stream.write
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
  addCarriageReturns(stream)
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
