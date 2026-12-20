import { describe, expect, it } from 'vitest'
import { chatReducer, initialChatState } from '../state.ts'

const message = {
  id: 'm1',
  seq: 1,
  conversationId: 'c1',
  author: 'user' as const,
  body: 'hello',
  status: 'complete',
  clientId: null,
  sentAt: '2026-12-12T09:00:00.000Z',
  editedAt: null,
  errorCode: null,
}

const conversations = [
  { id: 'c1', title: 'First', lastMessageAt: '2026-12-12T09:01:00.000Z' },
  { id: 'c2', title: 'Second', lastMessageAt: '2026-12-12T09:02:00.000Z' },
]

describe('chatReducer', () => {
  it('tracks the target, history picker, and selected conversation', () => {
    let state = chatReducer(initialChatState, { type: 'conversations', conversations })
    expect(state.conversations).toHaveLength(2)

    state = chatReducer(state, { type: 'history-open' })
    expect(state.historyOpen).toBe(true)

    state = chatReducer(state, { type: 'history-move', delta: 1 })
    expect(state.historyIndex).toBe(1)

    state = chatReducer(state, { type: 'history-move', delta: 5 })
    expect(state.historyIndex).toBe(1)

    state = chatReducer(state, {
      type: 'history',
      messages: [message],
      target: 'assistant',
      conversationId: 'c2',
      conversationTitle: 'Second',
    })
    expect(state.historyOpen).toBe(false)
    expect(state.conversationId).toBe('c2')
    expect(state.conversationTitle).toBe('Second')

    state = chatReducer(state, { type: 'target', target: 'owner' })
    expect(state.target).toBe('owner')
    expect(state.messages).toHaveLength(0)
  })

  it('clears the thread for a new assistant chat', () => {
    const loaded = chatReducer(initialChatState, {
      type: 'history',
      messages: [message],
      target: 'assistant',
      conversationId: 'c1',
      conversationTitle: 'First',
    })
    const state = chatReducer(loaded, { type: 'new-chat' })

    expect(state.messages).toHaveLength(0)
    expect(state.conversationId).toBeNull()
    expect(state.conversationTitle).toBeNull()
    expect(state.draft).toBe('')
  })

  it('adds an owner message optimistically', () => {
    const state = chatReducer(initialChatState, {
      type: 'owner-send-start',
      id: 'owner-1',
      body: 'hi',
    })

    expect(state.draft).toBe('')
    expect(state.sending).toBe(true)
    expect(state.messages[0]).toEqual({
      id: 'owner-1',
      author: 'user',
      body: 'hi',
      status: 'sending',
    })
  })

  it('marks chat unavailable', () => {
    const state = chatReducer(initialChatState, {
      type: 'unavailable',
      message: 'Chat is not configured',
    })
    expect(state.status).toBe('unavailable')
    expect(state.error).toBe('Chat is not configured')
  })

  it('starts and cancels a pairing', () => {
    const pairing = chatReducer(initialChatState, { type: 'pairing-request' })
    expect(pairing.status).toBe('pairing')

    const started = chatReducer(pairing, {
      type: 'pairing-code',
      code: 'ABCD-EFGH',
      pairUrl: 'https://example.com/ssh',
    })
    expect(started.pairCode).toBe('ABCD-EFGH')
    expect(started.pairUrl).toBe('https://example.com/ssh')

    const cancelled = chatReducer(started, { type: 'pairing-cancel' })
    expect(cancelled.status).toBe('signed-out')
    expect(cancelled.pairCode).toBeNull()
  })

  it('moves from linking to ready or locked', () => {
    const linking = chatReducer(initialChatState, { type: 'pairing-linked' })
    expect(linking.status).toBe('linking')

    const ready = chatReducer(linking, {
      type: 'me',
      login: 'visitor',
      eligible: true,
      reason: 'eligible',
    })
    expect(ready.status).toBe('ready')
    expect(ready.login).toBe('visitor')

    const locked = chatReducer(linking, {
      type: 'me',
      login: 'visitor',
      eligible: false,
      reason: 'account_too_new',
    })
    expect(locked.status).toBe('locked')
    expect(locked.lockReason).toBe('account_too_new')
  })

  it('replaces history and keeps ready on a history error', () => {
    const ready = chatReducer(initialChatState, {
      type: 'history',
      messages: [message],
    })
    expect(ready.messages).toHaveLength(1)
    expect(ready.messages[0]?.body).toBe('hello')

    const failed = chatReducer(ready, { type: 'history-error', message: 'offline' })
    expect(failed.status).toBe('ready')
    expect(failed.error).toBe('offline')
  })

  it('streams a send through delta, done, and stop', () => {
    const sent = chatReducer(initialChatState, {
      type: 'send-start',
      id: 'pending-1',
      body: 'question',
    })
    expect(sent.draft).toBe('')
    expect(sent.sentCount).toBe(1)
    expect(sent.sending).toBe(true)
    expect(sent.streaming).toBe(true)
    expect(sent.messages.map((entry) => entry.status)).toEqual(['sending', 'streaming'])

    const meta = chatReducer(sent, {
      type: 'meta',
      userId: 'user-1',
      assistantId: 'assistant-1',
    })
    expect(meta.messages[0]?.id).toBe('user-1')
    expect(meta.messages[1]?.id).toBe('assistant-1')

    const delta = chatReducer(meta, { type: 'stream-delta', text: 'answer' })
    expect(delta.messages[1]?.body).toBe('answer')

    const done = chatReducer(delta, { type: 'stream-done' })
    expect(done.streaming).toBe(false)
    expect(done.sending).toBe(false)
    expect(done.messages[1]?.status).toBe('complete')

    const stopped = chatReducer(meta, { type: 'stop' })
    expect(stopped.streaming).toBe(false)
    expect(stopped.messages).toHaveLength(1)
    expect(stopped.notice).toBe('Stopped.')
  })

  it('marks a failed stream and clears auth on expiry', () => {
    const sent = chatReducer(initialChatState, {
      type: 'send-start',
      id: 'pending-1',
      body: 'question',
    })
    const failed = chatReducer(sent, { type: 'stream-error', message: 'upstream failed' })
    expect(failed.error).toBe('upstream failed')
    expect(failed.messages).toHaveLength(1)
    expect(failed.messages[0]?.status).toBe('complete')

    const expired = chatReducer(failed, { type: 'auth-expired', notice: 'Sign in again' })
    expect(expired.status).toBe('signed-out')
    expect(expired.messages).toEqual([])
    expect(expired.login).toBeNull()
    expect(expired.notice).toBe('Sign in again')
  })
})
