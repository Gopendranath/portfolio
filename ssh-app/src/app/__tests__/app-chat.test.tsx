import { render } from 'ink-testing-library'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const hook = vi.hoisted(() => {
  interface HookState {
    status: string
    pairCode: string | null
    pairUrl: string | null
    login: string | null
    lockReason: string | null
    target: 'assistant' | 'owner'
    conversationId: string | null
    conversationTitle: string | null
    conversations: Array<{ id: string; title: string; lastMessageAt: string }>
    historyOpen: boolean
    historyIndex: number
    messages: Array<{
      id: string
      author: 'user' | 'assistant'
      body: string
      status: string
    }>
    draft: string
    sending: boolean
    streaming: boolean
    error: string | null
    notice: string | null
    sentCount: number
  }

  let state: HookState = {
    status: 'signed-out',
    pairCode: null,
    pairUrl: null,
    login: null,
    lockReason: null,
    target: 'assistant',
    conversationId: null,
    conversationTitle: null,
    conversations: [],
    historyOpen: false,
    historyIndex: 0,
    messages: [],
    draft: '',
    sending: false,
    streaming: false,
    error: null,
    notice: null,
    sentCount: 0,
  }

  return {
    get state() {
      return state
    },
    set state(next: HookState) {
      state = next
    },
    listeners: new Set<() => void>(),
    setState(next: HookState) {
      state = next
      for (const listener of this.listeners) {
        listener()
      }
    },
    beginPairing: vi.fn(),
    cancelPairing: vi.fn(),
    newChat: vi.fn(),
    send: vi.fn(),
    stop: vi.fn(),
    reload: vi.fn(),
    dismissError: vi.fn(),
    setDraft: vi.fn(),
    dispose: vi.fn(),
  }
})

vi.mock('../../chat/use-chat.ts', async () => {
  const { useSyncExternalStore } = await import('react')
  const controller = {
    getState: () => hook.state,
    subscribe: (listener: () => void) => {
      hook.listeners.add(listener)
      return () => hook.listeners.delete(listener)
    },
    beginPairing: hook.beginPairing,
    cancelPairing: hook.cancelPairing,
    newChat: hook.newChat,
    send: hook.send,
    stop: hook.stop,
    reload: hook.reload,
    dismissError: hook.dismissError,
    setDraft: hook.setDraft,
    dispose: hook.dispose,
  }
  return {
    useChat: () => {
      useSyncExternalStore(controller.subscribe, controller.getState, controller.getState)
      return controller
    },
  }
})

import { App } from '../app.tsx'

const settle = () => new Promise((resolve) => setTimeout(resolve, 20))

beforeEach(() => {
  hook.state = {
    ...hook.state,
    status: 'signed-out',
    messages: [],
    draft: '',
    error: null,
    notice: null,
    sending: false,
    streaming: false,
  }
  hook.beginPairing.mockReset()
  hook.newChat.mockReset()
  hook.reload.mockReset()
  hook.setDraft.mockReset()
})

describe('App chat routing', () => {
  it('opens Chat on 5 and starts pairing on Enter', async () => {
    const app = render(<App username="tester" />)
    app.stdin.write('5')
    await settle()
    expect(app.lastFrame()).toContain('Chat')

    app.stdin.write('\r')
    await settle()
    expect(hook.beginPairing).toHaveBeenCalled()
  })

  it('typing while composing does not quit or switch tabs', async () => {
    hook.state = { ...hook.state, status: 'ready', login: 'visitor' }
    const onQuit = vi.fn()
    const app = render(<App username="tester" onQuit={onQuit} />)

    app.stdin.write('5')
    await settle()
    app.stdin.write('\r')
    await settle()
    app.stdin.write('q')
    await settle()

    expect(hook.setDraft).toHaveBeenCalledWith('q')
    expect(onQuit).not.toHaveBeenCalled()
    expect(app.lastFrame()).toContain('[ chat ]')
  })

  it('starts a new assistant chat with ctrl+n', async () => {
    hook.state = { ...hook.state, status: 'ready', login: 'visitor' }
    const app = render(<App username="tester" />)
    app.stdin.write('5')
    await settle()
    app.stdin.write('\u000e')
    await settle()

    expect(hook.newChat).toHaveBeenCalledOnce()
  })

  it('treats typed letters as chat input instead of shortcuts', async () => {
    hook.state = { ...hook.state, status: 'ready', login: 'visitor' }
    const onQuit = vi.fn()
    const app = render(<App username="tester" onQuit={onQuit} />)

    app.stdin.write('5')
    await settle()
    for (const character of 'aqr') {
      app.stdin.write(character)
      await settle()
    }

    expect(hook.setDraft).toHaveBeenNthCalledWith(1, 'a')
    expect(hook.beginPairing).not.toHaveBeenCalled()
    expect(hook.reload).not.toHaveBeenCalled()
    expect(onQuit).not.toHaveBeenCalled()
    expect(app.lastFrame()).toContain('[ chat ]')
  })

  it('recovers when auth expires while composing', async () => {
    hook.state = { ...hook.state, status: 'ready', login: 'visitor' }
    const onQuit = vi.fn()
    const app = render(<App username="tester" onQuit={onQuit} />)

    app.stdin.write('5')
    await settle()
    app.stdin.write('\r')
    await settle()

    hook.setState({ ...hook.state, status: 'signed-out' })
    await settle()
    await settle()

    expect(app.lastFrame()).toContain('Press Enter to link this terminal.')

    app.stdin.write('\r')
    await settle()
    await settle()
    expect(hook.beginPairing).toHaveBeenCalled()

    app.stdin.write('q')
    await settle()
    expect(onQuit).toHaveBeenCalled()
  })
})
