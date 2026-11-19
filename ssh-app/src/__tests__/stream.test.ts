import { PassThrough } from 'node:stream'
import { describe, expect, it, vi } from 'vitest'
import { createPtyStream } from '../stream.ts'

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
})
