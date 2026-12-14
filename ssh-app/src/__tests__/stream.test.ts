import { PassThrough } from 'node:stream'
import { describe, expect, it, vi } from 'vitest'
import { createPtyStream } from '../stream.ts'

function drain(channel: PassThrough): string {
  const chunks: Buffer[] = []
  for (let chunk = channel.read(); chunk !== null; chunk = channel.read()) {
    chunks.push(chunk as Buffer)
  }
  return Buffer.concat(chunks).toString()
}

describe('createPtyStream', () => {
  it('shapes a channel like a TTY and emits resize', () => {
    const channel = new PassThrough()
    const stream = createPtyStream(channel, { cols: 100, rows: 30 })
    const onResize = vi.fn()
    stream.on('resize', onResize)

    expect(stream.isTTY).toBe(true)
    expect(stream.columns).toBe(100)
    expect(stream.rows).toBe(30)
    expect(() => stream.setRawMode(true)).not.toThrow()

    stream.resize(120, 40)
    expect(stream.columns).toBe(120)
    expect(stream.rows).toBe(40)
    expect(onResize).toHaveBeenCalledOnce()
  })

  it('clamps invalid sizes to 80x24', () => {
    const stream = createPtyStream(new PassThrough(), { cols: 0, rows: Number.NaN })
    expect(stream.columns).toBe(80)
    expect(stream.rows).toBe(24)
  })

  it('writes carriage returns before newlines', () => {
    const channel = new PassThrough()
    const stream = createPtyStream(channel, { cols: 80, rows: 24 })

    stream.write('a\nb\n')

    expect(drain(channel)).toBe('a\r\nb\r\n')
  })

  it('does not double carriage returns already present', () => {
    const channel = new PassThrough()
    const stream = createPtyStream(channel, { cols: 80, rows: 24 })

    stream.write('a\r\n')
    stream.write('b\rc\nd')

    expect(drain(channel)).toBe('a\r\nb\rc\r\nd')
  })

  it('keeps a carriage return split across writes intact', () => {
    const channel = new PassThrough()
    const stream = createPtyStream(channel, { cols: 80, rows: 24 })

    stream.write('a\r')
    stream.write('\nb')

    expect(drain(channel)).toBe('a\r\nb')
  })

  it('forwards write callbacks so Ink can finish its exit flush', async () => {
    const channel = new PassThrough()
    const stream = createPtyStream(channel, { cols: 80, rows: 24 })
    channel.resume()

    await new Promise<void>((resolve) => {
      stream.write('', () => resolve())
    })
  })
})
