export interface MeResponse {
  readonly user: {
    readonly id: string
    readonly githubLogin: string | null
    readonly githubCreatedAt: string | null
    readonly role: 'user' | 'owner'
  }
  readonly isOwner: boolean
  readonly aiEligible: boolean
  readonly aiReason: string
  readonly ownerUnreadCount: number
}

export interface AssistantConversation {
  readonly id: string
  readonly title: string
  readonly createdAt: string
  readonly lastMessageAt: string
}

export interface AssistantConversationPage {
  readonly conversations: readonly AssistantConversation[]
  readonly hasMore: boolean
  readonly nextCursor: string | null
}

export interface ChatMessage {
  readonly id: string
  readonly seq: number
  readonly conversationId: string
  readonly author: 'user' | 'owner' | 'assistant'
  readonly body: string
  readonly status: string
  readonly clientId: string | null
  readonly sentAt: string
  readonly editedAt: string | null
  readonly errorCode: string | null
}

export interface MessagePage {
  readonly messages: readonly ChatMessage[]
  readonly hasMore: boolean
  readonly nextCursor: number | null
}

export interface ApiErrorBody {
  readonly error: {
    readonly code: string
    readonly message: string
    readonly retryable: boolean
  }
}

export interface MetaEvent {
  readonly conversationId: string
  readonly userMessageId: string
  readonly assistantMessageId: string
}

export interface DoneEvent {
  readonly assistantMessageId: string
  readonly finishReason: string | null
  readonly truncated: boolean
  readonly outputTokens: number | null
}

export interface StreamErrorEvent {
  readonly code: string
  readonly message: string
  readonly retryable: boolean
}
