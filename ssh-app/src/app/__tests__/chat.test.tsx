import { render } from 'ink-testing-library'
import { useSyncExternalStore } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { type ChatState, initialChatState } from '../../chat/state.ts'
import type { ChatController } from '../../chat/use-chat.ts'
import { Chat } from '../screens/chat.tsx'
import { Shell } from '../shell.tsx'
import { ThemeProvider } from '../theme-context.tsx'

function makeChat(overrides: Partial<ChatState> = {}) {
  let state: ChatState = { ...initialChatState, ...overrides }
  const listeners = new Set<() => void>()
  const setState = (next: ChatState) => {
    state = next
    for (const listener of listeners) {
      listener()
    }
  }
  const chat: ChatController = {
    getState: () => state,
    subscribe: (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    beginPairing: vi.fn(),
    cancelPairing: vi.fn(),
    switchTarget: vi.fn(),
    newChat: vi.fn(),
    openHistory: vi.fn(),
    closeHistory: vi.fn(),
    moveHistory: vi.fn(),
    selectHistory: vi.fn(),
    send: vi.fn(),
    stop: vi.fn(),
    reload: vi.fn(),
    dismissError: vi.fn(),
    setDraft: vi.fn((value: string) => setState({ ...state, draft: value })),
    dispose: vi.fn(),
  }
  return { chat, setState }
}

function renderChat(chat: ChatController, composing = false, active = true, columns = 100) {
  return render(
    <ThemeProvider>
      <Harness chat={chat} composing={composing} active={active} columns={columns} />
    </ThemeProvider>,
  )
}

function Harness({
  chat,
  composing,
  active,
  columns,
}: {
  chat: ChatController
  composing: boolean
  active: boolean
  columns: number
}) {
  useSyncExternalStore(chat.subscribe, chat.getState, chat.getState)
  return (
    <Chat
      chat={chat}
      composing={composing}
      setComposing={vi.fn()}
      active={active}
      columns={columns}
    />
  )
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 20))

describe('Chat screen states', () => {
  it('renders the unavailable and signed-out states', () => {
    const unavailable = makeChat({
      status: 'unavailable',
      error: 'Chat is not configured on this server yet.',
    })
    expect(renderChat(unavailable.chat).lastFrame()).toContain('Chat is unavailable')

    const signedOut = makeChat({ status: 'signed-out' })
    const frame = renderChat(signedOut.chat).lastFrame()
    expect(frame).toContain('GitHub')
    expect(frame).toContain('link this terminal')
  })

  it('renders the pairing code and URL on separate lines', () => {
    const { chat } = makeChat({
      status: 'pairing',
      pairCode: 'ABCD-EFGH',
      pairUrl: 'https://gopendra.is-a.dev/ssh',
    })
    const output = renderChat(chat).lastFrame() ?? ''

    expect(output).toContain('ABCD-EFGH')
    expect(output).toContain('https://gopendra.is-a.dev/ssh')
    expect(output).toContain('waiting for GitHub')
  })

  it('renders linking, locked, and ready states', () => {
    expect(renderChat(makeChat({ status: 'linking' }).chat).lastFrame()).toContain(
      'Checking access',
    )

    const locked = makeChat({ status: 'locked', lockReason: 'account_too_new' })
    expect(renderChat(locked.chat).lastFrame()).toContain('one year old')

    const ready = makeChat({
      status: 'ready',
      login: 'visitor',
      sending: true,
      streaming: true,
      messages: [
        { id: '1', author: 'user', body: 'hello there', status: 'complete' },
        { id: '2', author: 'assistant', body: 'hi back', status: 'streaming' },
      ],
    })
    const output = renderChat(ready.chat).lastFrame() ?? ''
    expect(output).toContain('you')
    expect(output).toContain('assistant')
    expect(output).toContain('hello there')
    expect(output).toContain('hi back')
    expect(output).toContain('visitor')
    expect(output).toContain('assistant is typing')
  })
})

describe('Chat screen layout', () => {
  it('keeps the input visible with a long URL at 70x20', () => {
    const { chat } = makeChat({
      status: 'ready',
      login: 'visitor',
      messages: [
        {
          id: '1',
          author: 'assistant',
          body: `https://example.com/${'a'.repeat(120)}`,
          status: 'complete',
        },
      ],
    })
    const app = render(
      <ThemeProvider>
        <Shell active="chat" username="tester" columns={70} rows={20} helpOpen={false}>
          <Chat chat={chat} composing={false} setComposing={vi.fn()} active columns={70} />
        </Shell>
      </ThemeProvider>,
    )
    const output = app.lastFrame() ?? ''

    expect(output).toContain('›')
    expect(output).toContain('example.com')
  })

  it('keeps a long draft and counter visible on one line at 70x20', async () => {
    const { chat } = makeChat({
      status: 'ready',
      login: 'visitor',
      draft: 'x'.repeat(1850),
    })
    const app = renderChat(chat, true, true, 70)
    await settle()
    const output = app.lastFrame() ?? ''

    expect(output).toContain('█')
    expect(output).toContain('1850/2000')
  })

  it('scrolls history with the arrow keys in navigation mode', async () => {
    const messages = Array.from({ length: 12 }, (_, index) => ({
      id: String(index),
      author: 'assistant' as const,
      body: `message-${index}`,
      status: 'complete' as const,
    }))
    const { chat } = makeChat({ status: 'ready', login: 'visitor', messages })
    const app = render(
      <ThemeProvider>
        <Shell active="chat" username="tester" columns={70} rows={20} helpOpen={false}>
          <Chat chat={chat} composing={false} setComposing={vi.fn()} active columns={70} />
        </Shell>
      </ThemeProvider>,
    )
    await settle()
    const before = app.lastFrame()

    app.stdin.write('\u001b[A')
    await settle()

    expect(app.lastFrame()).not.toBe(before)
  })
})

describe('Chat composing input', () => {
  it('edits the draft, caps it, and sends on Enter', async () => {
    const { chat, setState } = makeChat({ status: 'ready', draft: 'ab' })
    const app = renderChat(chat, true)

    app.stdin.write('x')
    await settle()
    expect(chat.setDraft).toHaveBeenCalledWith('abx')

    setState({ ...chat.getState(), draft: 'ab' })
    await settle()
    app.stdin.write('\u007f')
    await settle()
    expect(chat.setDraft).toHaveBeenCalledWith('a')

    setState({ ...chat.getState(), draft: 'ab' })
    await settle()
    app.stdin.write('\u0015')
    await settle()
    expect(chat.setDraft).toHaveBeenCalledWith('')

    setState({ ...chat.getState(), draft: 'a'.repeat(1999) })
    await settle()
    app.stdin.write('bc')
    await settle()
    expect(vi.mocked(chat.setDraft).mock.calls.at(-1)?.[0]).toHaveLength(2000)

    setState({ ...chat.getState(), draft: 'send me' })
    await settle()
    app.stdin.write('\r')
    await settle()
    expect(chat.send).toHaveBeenCalled()
  })

  it('inserts q and ? as text while composing', async () => {
    const { chat } = makeChat({ status: 'ready', draft: '' })
    const app = renderChat(chat, true)

    app.stdin.write('q')
    await settle()
    app.stdin.write('?')
    await settle()

    expect(chat.setDraft).toHaveBeenCalledWith('q')
    expect(chat.setDraft).toHaveBeenCalledWith('q?')
  })

  it('stops a stream and blurs on Escape', async () => {
    const streaming = makeChat({ status: 'ready', streaming: true, draft: 'x' })
    const app = renderChat(streaming.chat, true)
    app.stdin.write('\u001b')
    await settle()
    expect(streaming.chat.stop).toHaveBeenCalled()

    const idle = makeChat({ status: 'ready', draft: 'x' })
    const idleApp = renderChat(idle.chat, true)
    idleApp.stdin.write('\u001b')
    await settle()
    expect(idle.chat.stop).not.toHaveBeenCalled()
  })

  it('dismisses an error with Escape in navigation mode', async () => {
    const { chat } = makeChat({ status: 'ready', error: 'boom' })
    const app = renderChat(chat, false)

    app.stdin.write('\u001b')
    await settle()
    expect(chat.dismissError).toHaveBeenCalled()
  })
})
