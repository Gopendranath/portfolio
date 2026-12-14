import { PassThrough } from 'node:stream'
import { describe, expect, it } from 'vitest'
import { createLogger } from '../log.ts'

describe('createLogger', () => {
  it('writes one JSON object per line', () => {
    const stream = new PassThrough()
    let output = ''
    stream.on('data', (chunk) => {
      output += chunk.toString()
    })

    createLogger(stream).info('session_open', { sessionId: 'abc', ip: '127.0.0.1' })

    expect(JSON.parse(output.trim())).toMatchObject({
      level: 'info',
      event: 'session_open',
      sessionId: 'abc',
      ip: '127.0.0.1',
    })
    expect(output.endsWith('\n')).toBe(true)
  })
})
