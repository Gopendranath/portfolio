import { describe, expect, it, vi } from 'vitest'
import {
  type ChatApiOptions,
  fetchConversations,
  fetchLatestConversation,
  fetchMe,
  fetchMessages,
  fetchOwnerMessages,
  markOwnerRead,
  sendChat,
  sendOwnerMessage,
} from '../client.ts'

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

function options(fetchImpl: typeof fetch): ChatApiOptions {
  return { apiUrl: 'http://localhost:8787', token: 'chat-token', fetchImpl }
}

function streamResponse(chunks: string[]): Response {
  const encoder = new TextEncoder()
  return new Response(
    new ReadableStream<Uint8Array>({
      start(controller) {
        for (const chunk of chunks) {
          controller.enqueue(encoder.encode(chunk))
        }
        controller.close()
      },
    }),
    { status: 200, headers: { 'content-type': 'text/event-stream' } },
  )
}

const me = {
  user: {
    id: 'user-1',
    githubLogin: 'visitor',
    githubCreatedAt: '2020-01-01T00:00:00.000Z',
    role: 'user',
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

function message(seq: number) {
  return {
    id: `message-${seq}`,
    seq,
    conversationId: 'conversation-1',
    author: 'assistant',
    body: `message ${seq}`,
    status: 'complete',
    clientId: null,
    sentAt: '2026-12-12T09:00:00.000Z',
    editedAt: null,
    errorCode: null,
  }
}

describe('chat api client', () => {
  it('fetches the current user with a bearer token', async () => {
    const fetchImpl = vi.fn(async () => json(me))
    await expect(fetchMe(options(fetchImpl))).resolves.toEqual(me)
    expect(fetchImpl).toHaveBeenCalledWith(
      'http://localhost:8787/api/me',
      expect.objectContaining({
        headers: expect.objectContaining({ authorization: 'Bearer chat-token' }),
      }),
    )
  })

  it('fetches the latest assistant conversation', async () => {
    const fetchImpl = vi.fn(async () =>
      json({ conversations: [conversation], hasMore: false, nextCursor: null }),
    )
    await expect(fetchLatestConversation(options(fetchImpl))).resolves.toEqual(conversation)
    expect(fetchImpl).toHaveBeenCalledWith(
      'http://localhost:8787/api/conversations/assistant?limit=20',
      expect.anything(),
    )
  })

  it('returns null when there is no conversation', async () => {
    const fetchImpl = vi.fn(async () =>
      json({ conversations: [], hasMore: false, nextCursor: null }),
    )
    await expect(fetchLatestConversation(options(fetchImpl))).resolves.toBeNull()
  })

  it('loads messages in sequence order', async () => {
    const fetchImpl = vi.fn(async () =>
      json({ messages: [message(2), message(1)], hasMore: false, nextCursor: null }),
    )

    const messages = await fetchMessages(options(fetchImpl), 'conversation-1')

    expect(messages.map((entry) => entry.seq)).toEqual([1, 2])
    expect(fetchImpl).toHaveBeenCalledWith(
      'http://localhost:8787/api/conversations/assistant/messages?limit=10&conversationId=conversation-1',
      expect.anything(),
    )
  })

  it('lists conversations and loads the owner thread', async () => {
    const conversationFetch = vi.fn(async () =>
      json({ conversations: [conversation], hasMore: false, nextCursor: null }),
    )
    await expect(fetchConversations(options(conversationFetch))).resolves.toEqual([conversation])

    const ownerFetch = vi.fn(async () =>
      json({ messages: [message(2), message(1)], hasMore: false, nextCursor: null }),
    )
    const messages = await fetchOwnerMessages(options(ownerFetch))

    expect(messages.map((entry) => entry.seq)).toEqual([1, 2])
    expect(ownerFetch).toHaveBeenCalledWith(
      'http://localhost:8787/api/conversations/owner/messages?limit=10',
      expect.anything(),
    )
  })

  it('sends an owner message and marks the thread read', async () => {
    const sent = message(1)
    const fetchImpl = vi.fn(async () => json({ message: sent }))

    await expect(
      sendOwnerMessage(options(fetchImpl), { body: 'hi', clientId: 'client-1' }),
    ).resolves.toEqual(sent)
    expect(fetchImpl).toHaveBeenCalledWith(
      'http://localhost:8787/api/chat/owner',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ body: 'hi', clientId: 'client-1' }),
      }),
    )

    const readFetch = vi.fn(async () => json({ ok: true }))
    await markOwnerRead(options(readFetch))
    expect(readFetch).toHaveBeenCalledWith(
      'http://localhost:8787/api/conversations/owner/read',
      expect.objectContaining({ method: 'POST' }),
    )
  })

  it('parses split SSE frames and reports terminal events', async () => {
    const fetchImpl = vi.fn(async () =>
      streamResponse([
        'event: meta\ndata: {"conversationId":"c1","userMessageId":"u1","assistantMessageId":"a1"}\n\n',
        'event: delta\ndata: {"text":"Hel',
        'lo"}\n\nevent: done\ndata: {"assistantMessageId":"a1","finishReason":"stop","truncated":false,"outputTokens":3}\n\n',
      ]),
    )
    const onMeta = vi.fn()
    const onDelta = vi.fn()
    const onDone = vi.fn()
    const onError = vi.fn()

    await sendChat(
      options(fetchImpl),
      { body: 'hi', clientId: 'client-1', conversationId: 'conversation-1' },
      { onMeta, onDelta, onDone, onError },
    )

    expect(onMeta).toHaveBeenCalledWith({
      conversationId: 'c1',
      userMessageId: 'u1',
      assistantMessageId: 'a1',
    })
    expect(onDelta).toHaveBeenCalledWith('Hello')
    expect(onDone).toHaveBeenCalledWith({
      assistantMessageId: 'a1',
      finishReason: 'stop',
      truncated: false,
      outputTokens: 3,
    })
    expect(onError).not.toHaveBeenCalled()
    expect(fetchImpl).toHaveBeenCalledWith(
      'http://localhost:8787/api/chat/assistant',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          body: 'hi',
          clientId: 'client-1',
          conversationId: 'conversation-1',
        }),
      }),
    )
  })

  it('reports an interrupted stream', async () => {
    const fetchImpl = vi.fn(async () =>
      streamResponse(['event: delta\ndata: {"text":"partial"}\n\n']),
    )
    const onError = vi.fn()

    await sendChat(
      options(fetchImpl),
      { body: 'hi', clientId: 'client-1', conversationId: null },
      { onError },
    )

    expect(onError).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'STREAM_INTERRUPTED', retryable: true }),
    )
  })

  it('ignores malformed frames', async () => {
    const fetchImpl = vi.fn(async () =>
      streamResponse(['not an event\n\nevent: delta\ndata: {bad}\n\n']),
    )
    const onDelta = vi.fn()
    const onError = vi.fn()

    await sendChat(
      options(fetchImpl),
      { body: 'hi', clientId: 'client-1', conversationId: null },
      { onDelta, onError },
    )

    expect(onDelta).not.toHaveBeenCalled()
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ code: 'STREAM_INTERRUPTED' }))
  })

  it('throws a typed error for a non-2xx response', async () => {
    const fetchImpl = vi.fn(async () =>
      json({ error: { code: 'RATE_LIMITED', message: 'slow down', retryable: true } }, 429),
    )

    await expect(fetchMe(options(fetchImpl))).rejects.toMatchObject({
      name: 'ChatClientError',
      status: 429,
      code: 'RATE_LIMITED',
      retryable: true,
    })
  })

  it('propagates an abort signal', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new DOMException('The operation was aborted', 'AbortError')
    })
    const controller = new AbortController()

    await expect(fetchMe(options(fetchImpl), controller.signal)).rejects.toMatchObject({
      name: 'AbortError',
    })
  })
})
