import '../force-color.ts'
import { render } from 'ink'
import { type ChatAppConfig, DEFAULT_CHAT_APP_CONFIG } from '../chat/config.ts'
import type { PtyStream } from '../stream.ts'
import { App } from './app.tsx'

export interface RenderAppOptions {
  readonly username: string
  readonly stream: PtyStream
  readonly chat?: ChatAppConfig
}

export interface RenderedSession {
  close(message?: string): Promise<void>
}

const EXIT_FLUSH_TIMEOUT_MS = 250

// A destroyed SSH channel can still look writable, so Ink's exit flush may
// never call back. Do not let a dead channel pin the session teardown open.
async function waitForExit(instance: ReturnType<typeof render>): Promise<void> {
  await new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, EXIT_FLUSH_TIMEOUT_MS)
    instance
      .waitUntilExit()
      .catch(() => {})
      .finally(() => {
        clearTimeout(timer)
        resolve()
      })
  })
}

export function renderApp({
  username,
  stream,
  chat = DEFAULT_CHAT_APP_CONFIG,
}: RenderAppOptions): RenderedSession {
  let finished = false

  const instance = render(<App username={username} chat={chat} />, {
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
    try {
      instance.unmount()
    } catch {
      // The channel is already torn down; there is nothing left to render.
    }
    await waitForExit(instance)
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
