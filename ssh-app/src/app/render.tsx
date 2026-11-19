import '../force-color.ts'
import { render } from 'ink'
import type { PtyStream } from '../stream.ts'
import { App } from './app.tsx'

export interface RenderAppOptions {
  readonly username: string
  readonly stream: PtyStream
}

export interface RenderedSession {
  close(message?: string): Promise<void>
}

export function renderApp({ username, stream }: RenderAppOptions): RenderedSession {
  let finished = false

  const instance = render(<App username={username} />, {
    stdin: stream as unknown as NodeJS.ReadStream,
    stdout: stream as unknown as NodeJS.WriteStream,
    stderr: stream as unknown as NodeJS.WriteStream,
    exitOnCtrlC: false,
    patchConsole: false,
    interactive: true,
    alternateScreen: true,
    maxFps: 15,
    incrementalRendering: true,
  })

  const shutdown = async (message?: string): Promise<void> => {
    if (finished) {
      return
    }
    finished = true
    instance.unmount()
    await instance.waitUntilExit().catch(() => {})
    if (message) {
      stream.write(`\r\n${message}\r\n`)
    }
    stream.exit?.(0)
    stream.end()
  }

  instance
    .waitUntilExit()
    .then(() => shutdown())
    .catch(() => shutdown())

  stream.once('close', () => {
    if (finished) {
      return
    }
    finished = true
    instance.unmount()
  })

  return { close: shutdown }
}
