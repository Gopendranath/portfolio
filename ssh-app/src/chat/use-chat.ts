import { randomUUID } from 'node:crypto'
import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { PairingError, type PairingStart, startPairing, waitForPairing } from './auth.ts'
import {
  ChatClientError,
  fetchConversations,
  fetchMe,
  fetchMessages,
  fetchOwnerMessages,
  markOwnerRead,
  sendChat,
  sendOwnerMessage,
} from './client.ts'
import type { ChatAppConfig } from './config.ts'
import type { AssistantConversation, MeResponse } from './protocol.ts'
import {
  type ChatAction,
  type ChatState,
  type ConversationView,
  chatReducer,
  initialChatState,
} from './state.ts'

export interface ChatController {
  getState(): ChatState
  subscribe(listener: () => void): () => void
  beginPairing(): void
  cancelPairing(): void
  switchTarget(): void
  newChat(): void
  openHistory(): void
  closeHistory(): void
  moveHistory(delta: number): void
  selectHistory(): void
  send(): void
  stop(): void
  reload(): void
  dismissError(): void
  setDraft(value: string): void
  dispose(): void
}

function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError'
}

function pairingMessage(error: unknown): string {
  if (error instanceof PairingError) {
    if (error.code === 'CHAT_UNAVAILABLE') {
      return 'Chat is not configured on this server yet.'
    }
    if (error.code === 'EXPIRED') {
      return 'The pairing code expired. Press Enter to start a new pairing.'
    }
    return error.message
  }
  return error instanceof Error ? error.message : 'Could not start the pairing.'
}

function chatMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong.'
}

function initialState(config: ChatAppConfig): ChatState {
  if (!config.apiUrl || !config.pairingSecret) {
    return chatReducer(initialChatState, {
      type: 'unavailable',
      message: 'Chat is not configured on this server yet.',
    })
  }
  return initialChatState
}

function toConversationView(conversation: AssistantConversation): ConversationView {
  return {
    id: conversation.id,
    title: conversation.title,
    lastMessageAt: conversation.lastMessageAt,
  }
}

export function createChatController(config: ChatAppConfig): ChatController {
  let state = initialState(config)
  const listeners = new Set<() => void>()
  let token: string | null = null
  let assistantConversationId: string | null = null
  let loadGeneration = 0
  let pairAbort: AbortController | null = null
  let sendAbort: AbortController | null = null

  function publish(next: ChatState): void {
    state = next
    for (const listener of listeners) {
      listener()
    }
  }

  function dispatch(action: ChatAction): void {
    publish(chatReducer(state, action))
  }

  function apiOptions(): { apiUrl: string; token: string } | null {
    return config.apiUrl && token ? { apiUrl: config.apiUrl, token } : null
  }

  function authExpired(message = 'Session expired. Press Enter to link again.'): void {
    token = null
    assistantConversationId = null
    loadGeneration += 1
    dispatch({ type: 'auth-expired', notice: message })
  }

  function handleLoadError(error: unknown): void {
    if (error instanceof ChatClientError && error.status === 401) {
      authExpired()
      return
    }
    dispatch({ type: 'history-error', message: chatMessage(error) })
  }

  async function loadIdentity(): Promise<void> {
    const api = apiOptions()
    if (!api) {
      authExpired()
      return
    }

    let me: MeResponse
    try {
      me = await fetchMe(api)
    } catch (error) {
      if (error instanceof ChatClientError && error.status === 401) {
        authExpired()
        return
      }
      token = null
      dispatch({ type: 'pairing-failed', message: chatMessage(error) })
      return
    }

    dispatch({
      type: 'me',
      login: me.user.githubLogin,
      eligible: me.aiEligible,
      reason: me.aiReason,
    })
    if (!me.aiEligible) {
      return
    }

    await loadAssistant()
  }

  async function loadAssistant(conversation?: ConversationView): Promise<void> {
    const generation = ++loadGeneration
    const api = apiOptions()
    if (!api) {
      authExpired()
      return
    }

    let conversations: ConversationView[]
    try {
      conversations = (await fetchConversations(api)).map(toConversationView)
    } catch (error) {
      if (generation === loadGeneration) {
        handleLoadError(error)
      }
      return
    }
    if (generation !== loadGeneration) {
      return
    }
    dispatch({ type: 'conversations', conversations })

    const selected =
      conversation ??
      conversations.find((entry) => entry.id === assistantConversationId) ??
      conversations[0] ??
      null

    if (!selected) {
      assistantConversationId = null
      dispatch({
        type: 'history',
        messages: [],
        target: 'assistant',
        conversationId: null,
        conversationTitle: null,
      })
      return
    }

    assistantConversationId = selected.id
    try {
      const messages = await fetchMessages(api, selected.id)
      if (generation !== loadGeneration) {
        return
      }
      dispatch({
        type: 'history',
        messages,
        target: 'assistant',
        conversationId: selected.id,
        conversationTitle: selected.title,
      })
    } catch (error) {
      if (generation === loadGeneration) {
        handleLoadError(error)
      }
    }
  }

  async function loadOwner(): Promise<void> {
    const generation = ++loadGeneration
    const api = apiOptions()
    if (!api) {
      authExpired()
      return
    }

    dispatch({ type: 'target', target: 'owner' })
    try {
      const messages = await fetchOwnerMessages(api)
      if (generation !== loadGeneration) {
        return
      }
      dispatch({
        type: 'history',
        messages,
        target: 'owner',
        conversationId: null,
        conversationTitle: 'Gopendranath',
      })
      void markOwnerRead(api).catch(() => {})
    } catch (error) {
      if (generation === loadGeneration) {
        handleLoadError(error)
      }
    }
  }

  async function refreshConversations(api: { apiUrl: string; token: string }): Promise<void> {
    try {
      const conversations = (await fetchConversations(api)).map(toConversationView)
      dispatch({ type: 'conversations', conversations })
    } catch (error) {
      if (error instanceof ChatClientError && error.status === 401) {
        authExpired()
      }
    }
  }

  async function runPairing(): Promise<void> {
    const apiUrl = config.apiUrl
    const pairingSecret = config.pairingSecret
    if (!apiUrl || !pairingSecret) {
      return
    }

    pairAbort?.abort()
    const abort = new AbortController()
    pairAbort = abort
    dispatch({ type: 'pairing-request' })

    const options = {
      apiUrl,
      pairUrl: config.pairUrl,
      pairingSecret,
    }

    try {
      const start: PairingStart = await startPairing(options, abort.signal)
      if (abort.signal.aborted) {
        return
      }
      dispatch({ type: 'pairing-code', code: start.code, pairUrl: start.pairUrl })

      const linked = await waitForPairing(start, options, abort.signal)
      if (abort.signal.aborted) {
        return
      }
      token = linked.token
      dispatch({ type: 'pairing-linked' })
      await loadIdentity()
    } catch (error) {
      if (isAbort(error) || abort.signal.aborted) {
        return
      }
      if (error instanceof PairingError && error.code === 'CHAT_UNAVAILABLE') {
        dispatch({ type: 'unavailable', message: pairingMessage(error) })
        return
      }
      dispatch({ type: 'pairing-failed', message: pairingMessage(error) })
    } finally {
      if (pairAbort === abort) {
        pairAbort = null
      }
    }
  }

  function validatedDraft(): string | null {
    if (state.status !== 'ready' || state.sending || state.streaming || !token) {
      return null
    }
    const body = state.draft.trim()
    if (!body) {
      return null
    }
    if (body.length > 2000) {
      dispatch({ type: 'error', message: 'Messages are limited to 2000 characters.' })
      return null
    }
    if (state.sentCount >= config.maxMessages) {
      dispatch({ type: 'error', message: 'Message limit reached for this session.' })
      return null
    }
    return body
  }

  async function runOwnerSend(): Promise<void> {
    const body = validatedDraft()
    const api = apiOptions()
    if (!body || !api) {
      return
    }

    const clientId = randomUUID().replaceAll('-', '')
    dispatch({ type: 'owner-send-start', id: `owner-${clientId}`, body })

    try {
      await sendOwnerMessage(api, { body, clientId })
      const messages = await fetchOwnerMessages(api)
      dispatch({
        type: 'history',
        messages,
        target: 'owner',
        conversationId: null,
        conversationTitle: 'Gopendranath',
      })
    } catch (error) {
      if (error instanceof ChatClientError && error.status === 401) {
        authExpired()
        return
      }
      dispatch({ type: 'stream-error', message: chatMessage(error) })
    }
  }

  async function runSend(): Promise<void> {
    if (state.target === 'owner') {
      await runOwnerSend()
      return
    }

    const body = validatedDraft()
    if (!body) {
      return
    }

    const api = apiOptions()
    if (!api) {
      authExpired()
      return
    }

    const abort = new AbortController()
    sendAbort = abort
    const clientId = randomUUID().replaceAll('-', '')
    dispatch({ type: 'send-start', id: `pending-${clientId}`, body })

    try {
      await sendChat(
        api,
        { body, clientId, conversationId: assistantConversationId },
        {
          onMeta: (event) => {
            assistantConversationId = event.conversationId
            dispatch({
              type: 'meta',
              userId: event.userMessageId,
              assistantId: event.assistantMessageId,
            })
          },
          onDelta: (text) => dispatch({ type: 'stream-delta', text }),
          onDone: () => dispatch({ type: 'stream-done' }),
          onError: (event) => dispatch({ type: 'stream-error', message: event.message }),
        },
        abort.signal,
      )
    } catch (error) {
      if (isAbort(error) || abort.signal.aborted) {
        return
      }
      if (error instanceof ChatClientError && error.status === 401) {
        authExpired()
        return
      }
      dispatch({ type: 'stream-error', message: chatMessage(error) })
    } finally {
      if (sendAbort === abort) {
        sendAbort = null
      }
    }
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    beginPairing() {
      void runPairing()
    },
    cancelPairing() {
      pairAbort?.abort()
      pairAbort = null
      dispatch({ type: 'pairing-cancel' })
    },
    switchTarget() {
      if (state.status !== 'ready') {
        return
      }
      if (state.target === 'assistant') {
        void loadOwner()
      } else {
        void loadAssistant()
      }
    },
    newChat() {
      if (state.status !== 'ready' || state.target !== 'assistant') {
        return
      }
      loadGeneration += 1
      assistantConversationId = null
      dispatch({ type: 'new-chat' })
    },
    openHistory() {
      if (state.status !== 'ready' || state.target !== 'assistant') {
        return
      }
      dispatch({ type: 'history-open' })
      const api = apiOptions()
      if (api) {
        void refreshConversations(api)
      }
    },
    closeHistory() {
      dispatch({ type: 'history-close' })
    },
    moveHistory(delta) {
      dispatch({ type: 'history-move', delta })
    },
    selectHistory() {
      const conversation = state.conversations[state.historyIndex]
      if (conversation) {
        void loadAssistant(conversation)
      }
    },
    send() {
      void runSend()
    },
    stop() {
      sendAbort?.abort()
      sendAbort = null
      dispatch({ type: 'stop' })
    },
    reload() {
      if (!token) {
        dispatch({ type: 'pairing-cancel' })
        return
      }
      if (state.status === 'locked') {
        dispatch({ type: 'pairing-linked' })
        void loadIdentity()
        return
      }
      if (state.target === 'owner') {
        void loadOwner()
        return
      }
      void loadAssistant()
    },
    dismissError() {
      dispatch({ type: 'dismiss' })
    },
    setDraft(value) {
      dispatch({ type: 'draft', value: value.slice(0, 2000) })
    },
    dispose() {
      pairAbort?.abort()
      sendAbort?.abort()
      pairAbort = null
      sendAbort = null
      listeners.clear()
    },
  }
}

export function useChat(config: ChatAppConfig): ChatController {
  const controller = useMemo(() => createChatController(config), [config])
  useEffect(() => () => controller.dispose(), [controller])
  useSyncExternalStore(controller.subscribe, controller.getState, controller.getState)
  return controller
}
