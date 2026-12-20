import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../auth.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../auth.ts')>()
  return {
    ...actual,
    startPairing: vi.fn(),
    waitForPairing: vi.fn(),
  }
})

vi.mock('../client.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../client.ts')>()
  return {
    ...actual,
    fetchMe: vi.fn(),
    fetchLatestConversation: vi.fn(),
    fetchConversations: vi.fn(),
    fetchMessages: vi.fn(),
    fetchOwnerMessages: vi.fn(),
    markOwnerRead: vi.fn(),
    sendChat: vi.fn(),
    sendOwnerMessage: vi.fn(),
  }
})

import { PairingError, startPairing, waitForPairing } from '../auth.ts'
import {
  ChatClientError,
  fetchConversations,
  fetchLatestConversation,
  fetchMe,
  fetchMessages,
  fetchOwnerMessages,
  markOwnerRead,
  sendChat,
} from '../client.ts'
import type { ChatAppConfig } from '../config.ts'
import { createChatController } from '../use-chat.ts'

const config: ChatAppConfig = {
  apiUrl: 'http://localhost:8787',
  pairUrl: 'https://example.com/ssh',
  pairingSecret: 'pairing-secret',
  maxMessages: 20,
}

const start = {
  code: 'ABCD-EFGH',
  secret: 'secret',
  expiresAt: new Date(Date.now() + 60_000).toISOString(),
  pairUrl: config.pairUrl,
}

const me = {
  user: {
    id: 'user-1',
    githubLogin: 'visitor',
    githubCreatedAt: '2020-01-01T00:00:00.000Z',
    role: 'user' as const,
  },
  isOwner: false,
  aiEligible: true,
  aiReason: 'eligible',
  ownerUnreadCount: 0,
}

const conversation = {
  id: 'conversation-1',
  title: 'Hello',
  createdAt: '2026-12-12T09:00:00.000Z',
  lastMessageAt: '2026-12-12T09:01:00.000Z',
}

beforeEach(() => {
  vi.mocked(startPairing).mockReset().mockResolvedValue(start)
  vi.mocked(waitForPairing)
    .mockReset()
    .mockResolvedValue({ token: 'chat-token', expiresAt: start.expiresAt })
  vi.mocked(fetchMe).mockReset().mockResolvedValue(me)
  vi.mocked(fetchLatestConversation).mockReset().mockResolvedValue(conversation)
  vi.mocked(fetchConversations).mockReset().mockResolvedValue([conversation])
  vi.mocked(fetchMessages).mockReset().mockResolvedValue([])
  vi.mocked(fetchOwnerMessages).mockReset().mockResolvedValue([])
  vi.mocked(markOwnerRead).mockReset().mockResolvedValue(undefined)
  vi.mocked(sendChat).mockReset()
})

async function readyController(): Promise<ReturnType<typeof createChatController>> {
  const controller = createChatController(config)
  controller.beginPairing()
  await vi.waitFor(() => {
    expect(controller.getState().status).toBe('ready')
  })
  return controller
}

describe('chat controller', () => {
  it('starts unavailable without an API URL or pairing secret', () => {
    expect(createChatController({ ...config, apiUrl: undefined }).getState().status).toBe(
      'unavailable',
    )
    expect(createChatController({ ...config, pairingSecret: undefined }).getState().status).toBe(
      'unavailable',
    )
  })

  it('pairs, checks identity, and loads history', async () => {
    vi.mocked(fetchMessages).mockResolvedValue([
      {
        id: 'm1',
        seq: 1,
        conversationId: conversation.id,
        author: 'user',
        body: 'hello',
        status: 'complete',
        clientId: null,
        sentAt: '2026-12-12T09:00:00.000Z',
        editedAt: null,
        errorCode: null,
      },
    ])
    const controller = await readyController()

    expect(controller.getState().login).toBe('visitor')
    expect(controller.getState().messages[0]?.body).toBe('hello')
    expect(fetchMessages).toHaveBeenCalledWith(
      { apiUrl: config.apiUrl, token: 'chat-token' },
      conversation.id,
    )
  })

  it('switches between the assistant and owner threads', async () => {
    const controller = await readyController()
    vi.mocked(fetchOwnerMessages).mockResolvedValue([
      {
        id: 'owner-1',
        seq: 1,
        conversationId: 'owner-conversation',
        author: 'owner',
        body: 'hello from owner',
        status: 'complete',
        clientId: null,
        sentAt: '2026-12-12T09:00:00.000Z',
        editedAt: null,
        errorCode: null,
      },
    ])

    controller.switchTarget()

    await vi.waitFor(() => {
      expect(controller.getState().target).toBe('owner')
      expect(controller.getState().messages[0]?.author).toBe('owner')
    })
    expect(markOwnerRead).toHaveBeenCalled()

    controller.switchTarget()
    await vi.waitFor(() => {
      expect(controller.getState().target).toBe('assistant')
    })
  })

  it('returns to the same assistant conversation after visiting the owner thread', async () => {
    const second = { ...conversation, id: 'conversation-2', title: 'Second' }
    vi.mocked(fetchConversations).mockResolvedValue([second, conversation])
    const controller = await readyController()

    expect(controller.getState().conversationId).toBe(second.id)

    controller.switchTarget()
    await vi.waitFor(() => {
      expect(controller.getState().target).toBe('owner')
    })

    controller.switchTarget()
    await vi.waitFor(() => {
      expect(controller.getState().target).toBe('assistant')
      expect(controller.getState().conversationId).toBe(second.id)
    })
  })

  it('opens a conversation from the history picker', async () => {
    const second = { ...conversation, id: 'conversation-2', title: 'Second' }
    vi.mocked(fetchConversations).mockResolvedValue([conversation, second])
    vi.mocked(fetchMessages).mockImplementation(async (_options, id) =>
      id === second.id
        ? [
            {
              id: 'm2',
              seq: 2,
              conversationId: second.id,
              author: 'assistant',
              body: 'second conversation',
              status: 'complete',
              clientId: null,
              sentAt: '2026-12-12T09:00:00.000Z',
              editedAt: null,
              errorCode: null,
            },
          ]
        : [],
    )
    const controller = await readyController()

    controller.openHistory()
    controller.moveHistory(1)
    controller.selectHistory()

    await vi.waitFor(() => {
      expect(controller.getState().conversationId).toBe(second.id)
      expect(controller.getState().conversationTitle).toBe('Second')
      expect(controller.getState().messages[0]?.body).toBe('second conversation')
    })
  })

  it('returns to signed-out when history rejects with 401', async () => {
    vi.mocked(fetchMessages).mockRejectedValueOnce(
      new ChatClientError(
        { error: { code: 'UNAUTHORIZED', message: 'expired', retryable: false } },
        401,
      ),
    )
    const controller = createChatController(config)
    controller.beginPairing()

    await vi.waitFor(() => {
      expect(controller.getState().status).toBe('signed-out')
    })
    expect(controller.getState().notice).toMatch(/session expired/i)
  })

  it('becomes unavailable when the pairing service is disabled', async () => {
    vi.mocked(startPairing).mockRejectedValueOnce(
      new PairingError('SSH chat is not configured', 'CHAT_UNAVAILABLE', 503),
    )
    const controller = createChatController(config)
    controller.beginPairing()

    await vi.waitFor(() => {
      expect(controller.getState().status).toBe('unavailable')
    })
  })

  it('streams a reply and ignores a second send', async () => {
    let release: (() => void) | undefined
    vi.mocked(sendChat).mockImplementation(async (_options, _input, handlers, signal) => {
      handlers.onMeta?.({
        conversationId: 'conversation-1',
        userMessageId: 'user-1',
        assistantMessageId: 'assistant-1',
      })
      handlers.onDelta?.('hel')
      await new Promise<void>((resolve, reject) => {
        release = resolve
        signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
      })
      handlers.onDelta?.('lo')
      handlers.onDone?.({
        assistantMessageId: 'assistant-1',
        finishReason: 'stop',
        truncated: false,
        outputTokens: 2,
      })
    })

    const controller = await readyController()
    controller.setDraft('question')
    controller.send()
    controller.send()

    expect(sendChat).toHaveBeenCalledTimes(1)
    await vi.waitFor(() => {
      expect(controller.getState().messages[1]?.body).toBe('hel')
    })

    release?.()
    await vi.waitFor(() => {
      expect(controller.getState().streaming).toBe(false)
    })
    expect(controller.getState().messages[1]?.body).toBe('hello')
    expect(controller.getState().messages[1]?.status).toBe('complete')
  })

  it('uses a fresh client id for every send', async () => {
    vi.mocked(sendChat).mockImplementation(async (_options, _input, handlers) => {
      handlers.onDone?.({
        assistantMessageId: 'assistant-1',
        finishReason: 'stop',
        truncated: false,
        outputTokens: 1,
      })
    })
    const controller = await readyController()

    controller.setDraft('one')
    controller.send()
    await vi.waitFor(() => {
      expect(controller.getState().streaming).toBe(false)
    })
    controller.setDraft('two')
    controller.send()
    await vi.waitFor(() => {
      expect(controller.getState().streaming).toBe(false)
    })

    const ids = vi
      .mocked(sendChat)
      .mock.calls.map((call) => (call[1] as { clientId: string }).clientId)
    expect(ids).toHaveLength(2)
    expect(new Set(ids).size).toBe(2)
  })

  it('stops a stream and keeps the conversation usable', async () => {
    vi.mocked(sendChat).mockImplementation(
      async (_options, _input, _handlers, signal) =>
        new Promise<void>((_resolve, reject) => {
          signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
        }),
    )

    const controller = await readyController()
    controller.setDraft('question')
    controller.send()
    await vi.waitFor(() => {
      expect(controller.getState().streaming).toBe(true)
    })

    controller.stop()
    await vi.waitFor(() => {
      expect(controller.getState().streaming).toBe(false)
    })
    expect(controller.getState().notice).toBe('Stopped.')
    expect(controller.getState().status).toBe('ready')
  })

  it('shows the locked state for an ineligible account', async () => {
    vi.mocked(fetchMe).mockResolvedValueOnce({
      ...me,
      aiEligible: false,
      aiReason: 'account_too_new',
    })
    const controller = createChatController(config)
    controller.beginPairing()

    await vi.waitFor(() => {
      expect(controller.getState().status).toBe('locked')
    })
    expect(controller.getState().lockReason).toBe('account_too_new')
    expect(fetchLatestConversation).not.toHaveBeenCalled()
  })
})
