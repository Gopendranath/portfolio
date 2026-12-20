import type { ChatMessage } from './protocol.ts'

export type ChatStatus = 'unavailable' | 'signed-out' | 'pairing' | 'linking' | 'locked' | 'ready'

export type ChatMessageStatus = 'complete' | 'streaming' | 'sending' | 'failed'

export type ChatTarget = 'assistant' | 'owner'

export interface ChatMessageView {
  readonly id: string
  readonly author: 'user' | 'assistant' | 'owner'
  readonly body: string
  readonly status: ChatMessageStatus
}

export interface ConversationView {
  readonly id: string
  readonly title: string
  readonly lastMessageAt: string
}

export interface ChatState {
  readonly status: ChatStatus
  readonly pairCode: string | null
  readonly pairUrl: string | null
  readonly login: string | null
  readonly lockReason: string | null
  readonly target: ChatTarget
  readonly conversationId: string | null
  readonly conversationTitle: string | null
  readonly conversations: readonly ConversationView[]
  readonly historyOpen: boolean
  readonly historyIndex: number
  readonly messages: readonly ChatMessageView[]
  readonly draft: string
  readonly sending: boolean
  readonly streaming: boolean
  readonly error: string | null
  readonly notice: string | null
  readonly sentCount: number
}

export type ChatAction =
  | { readonly type: 'unavailable'; readonly message: string }
  | { readonly type: 'pairing-request' }
  | { readonly type: 'pairing-code'; readonly code: string; readonly pairUrl: string }
  | { readonly type: 'pairing-cancel' }
  | { readonly type: 'pairing-failed'; readonly message: string }
  | { readonly type: 'pairing-linked' }
  | {
      readonly type: 'me'
      readonly login: string | null
      readonly eligible: boolean
      readonly reason: string
    }
  | {
      readonly type: 'history'
      readonly messages: readonly ChatMessage[]
      readonly target?: ChatTarget
      readonly conversationId?: string | null
      readonly conversationTitle?: string | null
    }
  | { readonly type: 'history-error'; readonly message: string }
  | { readonly type: 'conversations'; readonly conversations: readonly ConversationView[] }
  | { readonly type: 'target'; readonly target: ChatTarget }
  | { readonly type: 'history-open' }
  | { readonly type: 'history-close' }
  | { readonly type: 'history-move'; readonly delta: number }
  | { readonly type: 'owner-send-start'; readonly id: string; readonly body: string }
  | { readonly type: 'new-chat' }
  | { readonly type: 'auth-expired'; readonly notice: string }
  | { readonly type: 'send-start'; readonly id: string; readonly body: string }
  | {
      readonly type: 'meta'
      readonly userId: string
      readonly assistantId: string
    }
  | { readonly type: 'stream-delta'; readonly text: string }
  | { readonly type: 'stream-done' }
  | { readonly type: 'stream-error'; readonly message: string }
  | { readonly type: 'stop' }
  | { readonly type: 'error'; readonly message: string }
  | { readonly type: 'dismiss' }
  | { readonly type: 'draft'; readonly value: string }

export const initialChatState: ChatState = {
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

function updateMessage(
  messages: readonly ChatMessageView[],
  predicate: (message: ChatMessageView) => boolean,
  update: (message: ChatMessageView) => ChatMessageView,
): ChatMessageView[] {
  return messages.map((message) => (predicate(message) ? update(message) : message))
}

function historyMessage(message: ChatMessage): ChatMessageView {
  return {
    id: message.id,
    author: message.author,
    body: message.body,
    status: 'complete',
  }
}

function clampHistoryIndex(index: number, length: number): number {
  if (length === 0) {
    return 0
  }
  return Math.min(Math.max(index, 0), length - 1)
}

export function chatReducer(state: ChatState, action: ChatAction): ChatState {
  switch (action.type) {
    case 'unavailable':
      return { ...state, status: 'unavailable', error: action.message }
    case 'pairing-request':
      return {
        ...state,
        status: 'pairing',
        pairCode: null,
        pairUrl: null,
        error: null,
        notice: null,
      }
    case 'pairing-code':
      return {
        ...state,
        status: 'pairing',
        pairCode: action.code,
        pairUrl: action.pairUrl,
      }
    case 'pairing-cancel':
      return {
        ...state,
        status: 'signed-out',
        pairCode: null,
        pairUrl: null,
      }
    case 'pairing-failed':
      return {
        ...state,
        status: 'signed-out',
        pairCode: null,
        pairUrl: null,
        error: action.message,
      }
    case 'pairing-linked':
      return {
        ...state,
        status: 'linking',
        pairCode: null,
        pairUrl: null,
        error: null,
      }
    case 'me':
      return {
        ...state,
        status: action.eligible ? 'ready' : 'locked',
        login: action.login,
        lockReason: action.eligible ? null : action.reason,
      }
    case 'history':
      return {
        ...state,
        status: 'ready',
        target: action.target ?? state.target,
        conversationId:
          action.conversationId === undefined ? state.conversationId : action.conversationId,
        conversationTitle:
          action.conversationTitle === undefined
            ? state.conversationTitle
            : action.conversationTitle,
        messages: action.messages.map(historyMessage),
        historyOpen: false,
        sending: false,
        streaming: false,
        error: null,
      }
    case 'history-error':
      return { ...state, status: 'ready', error: action.message }
    case 'auth-expired':
      return {
        ...state,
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
        notice: action.notice,
      }
    case 'send-start':
      return {
        ...state,
        messages: [
          ...state.messages,
          { id: action.id, author: 'user', body: action.body, status: 'sending' },
          { id: 'streaming', author: 'assistant', body: '', status: 'streaming' },
        ],
        draft: '',
        sending: true,
        streaming: true,
        error: null,
        notice: null,
        sentCount: state.sentCount + 1,
      }
    case 'meta':
      return {
        ...state,
        messages: state.messages.map((message) => {
          if (message.status === 'sending') {
            return { ...message, id: action.userId, status: 'complete' }
          }
          if (message.status === 'streaming') {
            return { ...message, id: action.assistantId }
          }
          return message
        }),
      }
    case 'stream-delta':
      return {
        ...state,
        messages: updateMessage(
          state.messages,
          (message) => message.status === 'streaming',
          (message) => ({ ...message, body: message.body + action.text }),
        ),
      }
    case 'stream-done':
      return {
        ...state,
        sending: false,
        streaming: false,
        messages: updateMessage(
          state.messages,
          (message) => message.status === 'streaming',
          (message) => ({ ...message, status: 'complete' }),
        ),
      }
    case 'stream-error': {
      const withoutEmptyStream = state.messages.filter(
        (message) => !(message.status === 'streaming' && message.body.trim().length === 0),
      )
      const messages = updateMessage(
        withoutEmptyStream,
        (message) => message.status === 'streaming',
        (message) => ({ ...message, status: 'failed' }),
      )

      return {
        ...state,
        sending: false,
        streaming: false,
        error: action.message,
        messages: updateMessage(
          messages,
          (message) => message.status === 'sending',
          (message) => ({ ...message, status: 'complete' }),
        ),
      }
    }
    case 'stop': {
      const last = state.messages.at(-1)
      const dropEmptyStream = last?.status === 'streaming' && last.body.trim().length === 0 ? 1 : 0
      const messages = dropEmptyStream
        ? state.messages.slice(0, -1)
        : updateMessage(
            state.messages,
            (message) => message.status === 'streaming',
            (message) => ({ ...message, status: 'complete' }),
          )

      return {
        ...state,
        messages: updateMessage(
          messages,
          (message) => message.status === 'sending',
          (message) => ({
            ...message,
            status: 'complete',
          }),
        ),
        sending: false,
        streaming: false,
        notice: 'Stopped.',
      }
    }
    case 'conversations':
      return {
        ...state,
        conversations: action.conversations,
        historyIndex: clampHistoryIndex(state.historyIndex, action.conversations.length),
      }
    case 'target':
      return {
        ...state,
        target: action.target,
        conversationId: action.target === 'assistant' ? state.conversationId : null,
        conversationTitle: action.target === 'assistant' ? state.conversationTitle : null,
        messages: [],
        historyOpen: false,
        sending: false,
        streaming: false,
        error: null,
        notice: null,
      }
    case 'history-open':
      return {
        ...state,
        historyOpen: true,
        historyIndex: clampHistoryIndex(state.historyIndex, state.conversations.length),
      }
    case 'history-close':
      return { ...state, historyOpen: false }
    case 'history-move':
      return {
        ...state,
        historyIndex: clampHistoryIndex(
          state.historyIndex + action.delta,
          state.conversations.length,
        ),
      }
    case 'owner-send-start':
      return {
        ...state,
        messages: [
          ...state.messages,
          { id: action.id, author: 'user', body: action.body, status: 'sending' },
        ],
        draft: '',
        sending: true,
        error: null,
        notice: null,
        sentCount: state.sentCount + 1,
      }
    case 'new-chat':
      return {
        ...state,
        messages: [],
        conversationId: null,
        conversationTitle: null,
        historyOpen: false,
        draft: '',
        sending: false,
        streaming: false,
        error: null,
        notice: null,
      }
    case 'error':
      return { ...state, error: action.message }
    case 'dismiss':
      return { ...state, error: null, notice: null }
    case 'draft':
      return { ...state, draft: action.value }
    default:
      return state
  }
}
