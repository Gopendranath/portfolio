import type {
  ApiErrorBody,
  AssistantConversation,
  AssistantConversationPage,
  ChatMessage,
  DoneEvent,
  MeResponse,
  MessagePage,
  MetaEvent,
  StreamErrorEvent,
} from './protocol.ts'

export interface ChatApiOptions {
  readonly apiUrl: string
  readonly token: string
  readonly fetchImpl?: typeof fetch
}

export class ChatClientError extends Error {
  readonly status: number
  readonly code: string
  readonly retryable: boolean

  constructor(body: ApiErrorBody | null, status: number) {
    super(body?.error.message ?? `Chat request failed with status ${status}`)
    this.name = 'ChatClientError'
    this.status = status
    this.code = body?.error.code ?? 'INTERNAL'
    this.retryable = body?.error.retryable ?? status >= 500
  }
}

export interface SendChatInput {
  readonly body: string
  readonly clientId: string
  readonly conversationId: string | null
}

export interface SendHandlers {
  readonly onMeta?: (event: MetaEvent) => void
  readonly onDelta?: (text: string) => void
  readonly onDone?: (event: DoneEvent) => void
  readonly onError?: (event: StreamErrorEvent) => void
}

function trimUrl(url: string): string {
  return url.replace(/\/+$/, '')
}

async function readError(response: Response): Promise<ApiErrorBody | null> {
  try {
    return (await response.json()) as ApiErrorBody
  } catch {
    return null
  }
}

async function requestJson<T>(
  options: ChatApiOptions,
  path: string,
  signal?: AbortSignal,
): Promise<T> {
  const fetchImpl = options.fetchImpl ?? fetch
  const response = await fetchImpl(`${trimUrl(options.apiUrl)}${path}`, {
    headers: { authorization: `Bearer ${options.token}` },
    signal,
  })
  if (!response.ok) {
    throw new ChatClientError(await readError(response), response.status)
  }
  return (await response.json()) as T
}

export function fetchMe(options: ChatApiOptions, signal?: AbortSignal): Promise<MeResponse> {
  return requestJson<MeResponse>(options, '/api/me', signal)
}

export async function fetchLatestConversation(
  options: ChatApiOptions,
  signal?: AbortSignal,
): Promise<AssistantConversation | null> {
  const page = await requestJson<AssistantConversationPage>(
    options,
    '/api/conversations/assistant?limit=20',
    signal,
  )
  return page.conversations[0] ?? null
}

export async function fetchConversations(
  options: ChatApiOptions,
  signal?: AbortSignal,
): Promise<AssistantConversation[]> {
  const page = await requestJson<AssistantConversationPage>(
    options,
    '/api/conversations/assistant?limit=20',
    signal,
  )
  return [...page.conversations]
}

export async function fetchOwnerMessages(
  options: ChatApiOptions,
  signal?: AbortSignal,
): Promise<ChatMessage[]> {
  const page = await requestJson<MessagePage>(
    options,
    '/api/conversations/owner/messages?limit=20',
    signal,
  )
  return [...page.messages].sort((left, right) => left.seq - right.seq)
}

export async function markOwnerRead(options: ChatApiOptions, signal?: AbortSignal): Promise<void> {
  const fetchImpl = options.fetchImpl ?? fetch
  const response = await fetchImpl(`${trimUrl(options.apiUrl)}/api/conversations/owner/read`, {
    method: 'POST',
    headers: { authorization: `Bearer ${options.token}` },
    signal,
  })
  if (!response.ok) {
    throw new ChatClientError(await readError(response), response.status)
  }
}

export async function sendOwnerMessage(
  options: ChatApiOptions,
  input: { readonly body: string; readonly clientId: string },
  signal?: AbortSignal,
): Promise<ChatMessage> {
  const fetchImpl = options.fetchImpl ?? fetch
  const response = await fetchImpl(`${trimUrl(options.apiUrl)}/api/chat/owner`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${options.token}`,
    },
    body: JSON.stringify(input),
    signal,
  })
  if (!response.ok) {
    throw new ChatClientError(await readError(response), response.status)
  }
  const data = (await response.json()) as { message: ChatMessage }
  return data.message
}

export async function fetchMessages(
  options: ChatApiOptions,
  conversationId: string,
  signal?: AbortSignal,
): Promise<ChatMessage[]> {
  const query = new URLSearchParams({ limit: '10', conversationId })
  const page = await requestJson<MessagePage>(
    options,
    `/api/conversations/assistant/messages?${query.toString()}`,
    signal,
  )
  return [...page.messages].sort((left, right) => left.seq - right.seq)
}

function dispatchFrame(frame: string, handlers: SendHandlers): boolean {
  let event = ''
  const dataLines: string[] = []

  for (const line of frame.split('\n')) {
    if (line.startsWith('event:')) {
      event = line.slice(6).trim()
    } else if (line.startsWith('data:')) {
      dataLines.push(line.slice(5).trim())
    }
  }

  if (!event || dataLines.length === 0) {
    return false
  }

  let data: unknown
  try {
    data = JSON.parse(dataLines.join('\n'))
  } catch {
    return false
  }

  if (event === 'meta') {
    const meta = data as MetaEvent
    if (typeof meta.conversationId === 'string') {
      handlers.onMeta?.(meta)
    }
    return false
  }
  if (event === 'delta') {
    const text = (data as { text?: unknown }).text
    if (typeof text === 'string') {
      handlers.onDelta?.(text)
    }
    return false
  }
  if (event === 'done') {
    handlers.onDone?.(data as DoneEvent)
    return true
  }
  if (event === 'error') {
    handlers.onError?.(data as StreamErrorEvent)
    return true
  }
  return false
}

export async function sendChat(
  options: ChatApiOptions,
  input: SendChatInput,
  handlers: SendHandlers,
  signal?: AbortSignal,
): Promise<void> {
  const fetchImpl = options.fetchImpl ?? fetch
  const response = await fetchImpl(`${trimUrl(options.apiUrl)}/api/chat/assistant`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${options.token}`,
    },
    body: JSON.stringify(input),
    signal,
  })

  if (!response.ok) {
    throw new ChatClientError(await readError(response), response.status)
  }
  if (!response.body) {
    handlers.onError?.({
      code: 'UPSTREAM_ERROR',
      message: 'The assistant returned no stream',
      retryable: true,
    })
    return
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let terminal = false

  while (true) {
    const { done, value } = await reader.read()
    if (done) {
      break
    }
    buffer += decoder.decode(value, { stream: true })

    let boundary = buffer.indexOf('\n\n')
    while (boundary !== -1) {
      const frame = buffer.slice(0, boundary)
      buffer = buffer.slice(boundary + 2)
      if (dispatchFrame(frame, handlers)) {
        terminal = true
      }
      boundary = buffer.indexOf('\n\n')
    }
  }

  if (!terminal) {
    handlers.onError?.({
      code: 'STREAM_INTERRUPTED',
      message: 'The response was interrupted.',
      retryable: true,
    })
  }
}
