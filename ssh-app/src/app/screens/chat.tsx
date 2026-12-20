import { Box, type DOMElement, Text, useBoxMetrics, useInput } from 'ink'
import { type ReactElement, useEffect, useRef, useState } from 'react'
import type { ChatState } from '../../chat/state.ts'
import type { ChatController } from '../../chat/use-chat.ts'
import { useTheme } from '../theme-context.tsx'

export interface ChatProps {
  readonly chat: ChatController
  readonly composing: boolean
  readonly setComposing: (value: boolean) => void
  readonly active: boolean
  readonly columns: number
}

const MAX_MESSAGE_LENGTH = 2000
const ERROR_COLOR = '#ff6b6b'

function lockMessage(reason: string | null): string {
  return reason === 'account_too_new'
    ? 'Your GitHub account must be at least one year old to use the assistant.'
    : 'We could not verify your GitHub account age. Try again later.'
}

function stripControl(input: string): string {
  let output = ''
  for (const character of input) {
    const code = character.codePointAt(0) ?? 0
    if (code >= 32 && code !== 127) {
      output += character
    }
  }
  return output
}

function MessageList({ state }: { state: ChatState }): ReactElement {
  const { theme } = useTheme()

  return (
    <>
      {state.messages.map((message) => (
        <Box key={message.id} flexDirection="column" marginBottom={1}>
          <Text bold color={message.author === 'user' ? theme.ink : theme.accent}>
            {message.author === 'user'
              ? 'you'
              : message.author === 'owner'
                ? 'Gopendranath'
                : 'assistant'}
          </Text>
          <Text color={message.status === 'failed' ? ERROR_COLOR : theme.ink}>
            {message.body || (message.status === 'streaming' ? '…' : '')}
          </Text>
        </Box>
      ))}
    </>
  )
}

function StatusBody({
  state,
  theme,
}: {
  state: ChatState
  theme: ReturnType<typeof useTheme>['theme']
}): ReactElement {
  if (state.status === 'unavailable') {
    return (
      <>
        <Text bold color={theme.accent}>
          Chat is unavailable
        </Text>
        <Text color={theme.muted}>{state.error ?? 'Chat is not configured on this server.'}</Text>
        <Text color={theme.muted}>Set CHAT_API_URL and SSH_PAIRING_SECRET to enable it.</Text>
      </>
    )
  }

  if (state.status === 'signed-out') {
    return (
      <>
        <Text bold color={theme.accent}>
          Chat
        </Text>
        <Text color={theme.muted}>Chat uses GitHub.</Text>
        <Text color={theme.ink}>Press Enter to link this terminal.</Text>
        {state.notice ? <Text color={theme.accent}>{state.notice}</Text> : null}
        {state.error ? <Text color={ERROR_COLOR}>{state.error}</Text> : null}
      </>
    )
  }

  if (state.status === 'pairing') {
    return (
      <>
        <Text bold color={theme.accent}>
          Chat
        </Text>
        <Text color={theme.ink}>Open this URL in your browser:</Text>
        <Text color={theme.accent}>{state.pairUrl}</Text>
        <Text color={theme.ink}>Enter this code:</Text>
        <Text bold color={theme.accent}>
          {state.pairCode ?? 'connecting…'}
        </Text>
        <Text color={theme.muted}>waiting for GitHub… · Esc cancel</Text>
      </>
    )
  }

  if (state.status === 'linking') {
    return (
      <>
        <Text bold color={theme.accent}>
          Chat
        </Text>
        <Text color={theme.ink}>Signed in. Checking access…</Text>
      </>
    )
  }

  if (state.status === 'locked') {
    return (
      <>
        <Text bold color={theme.accent}>
          Chat locked
        </Text>
        <Text color={theme.muted}>{lockMessage(state.lockReason)}</Text>
        <Text color={theme.muted}>r retry · a link another account</Text>
      </>
    )
  }

  return <MessageList state={state} />
}

export function Chat({ chat, composing, setComposing, active, columns }: ChatProps): ReactElement {
  const { theme } = useTheme()
  const state = chat.getState()
  const viewportRef = useRef<DOMElement>(null)
  const contentRef = useRef<DOMElement>(null)
  const viewport = useBoxMetrics(viewportRef)
  const content = useBoxMetrics(contentRef)
  const [scrollFromBottom, setScrollFromBottom] = useState(0)
  const maxOffset =
    state.status === 'ready' ? Math.max(0, content.height - viewport.clientHeight) : 0
  const scroll = Math.min(scrollFromBottom, maxOffset)
  const offset = Math.max(0, maxOffset - scroll)
  const maxOffsetRef = useRef(0)
  useEffect(() => {
    maxOffsetRef.current = maxOffset
  }, [maxOffset])

  const HISTORY_WINDOW = 8
  const historyStart = Math.max(
    0,
    Math.min(
      state.historyIndex - Math.floor(HISTORY_WINDOW / 2),
      state.conversations.length - HISTORY_WINDOW,
    ),
  )
  const visibleConversations = state.conversations.slice(
    historyStart,
    historyStart + HISTORY_WINDOW,
  )

  const counter = state.draft.length >= 1800 ? ` ${state.draft.length}/${MAX_MESSAGE_LENGTH}` : ''
  const tailWidth = Math.max(8, columns - 11 - counter.length)
  const draftTail =
    state.draft.length > tailWidth
      ? Array.from(state.draft).slice(-tailWidth).join('')
      : state.draft

  useInput(
    (input, key) => {
      if (key.upArrow) {
        setScrollFromBottom((value) => Math.min(maxOffsetRef.current, value + 1))
        return
      }
      if (key.downArrow) {
        setScrollFromBottom((value) => Math.max(0, value - 1))
        return
      }
      if (key.escape) {
        if (state.streaming) {
          chat.stop()
        } else {
          setComposing(false)
        }
        return
      }

      if (key.return) {
        if (state.draft.trim()) {
          chat.send()
        }
        return
      }

      if (key.backspace || key.delete) {
        chat.setDraft(Array.from(state.draft).slice(0, -1).join(''))
        return
      }

      if (key.ctrl && input === 'u') {
        chat.setDraft('')
        return
      }

      if (key.ctrl || key.meta) {
        return
      }

      const text = stripControl(input)
      if (!text) {
        return
      }
      chat.setDraft((state.draft + text).slice(0, MAX_MESSAGE_LENGTH))
    },
    { isActive: active && composing },
  )

  useInput(
    (_input, key) => {
      if (state.historyOpen) {
        return
      }
      if (key.upArrow) {
        setScrollFromBottom((value) => Math.min(maxOffsetRef.current, value + 1))
      } else if (key.downArrow) {
        setScrollFromBottom((value) => Math.max(0, value - 1))
      } else if (key.escape) {
        if (state.streaming) {
          chat.stop()
        } else if (state.status === 'pairing') {
          chat.cancelPairing()
        } else {
          chat.dismissError()
        }
      }
    },
    { isActive: active && !composing },
  )

  return (
    <Box flexDirection="column" flexGrow={1}>
      {state.historyOpen ? (
        <Box flexDirection="column" marginBottom={1} flexShrink={0}>
          <Text bold color={theme.accent}>
            History
          </Text>
          {state.conversations.length === 0 ? (
            <Text color={theme.muted}>No conversations yet.</Text>
          ) : (
            visibleConversations.map((conversation, offset) => {
              const index = historyStart + offset
              const active = index === state.historyIndex
              return (
                <Text key={conversation.id} bold={active} color={active ? theme.accent : theme.ink}>
                  {active ? '▸ ' : '  '}
                  {conversation.title || 'Untitled'}
                </Text>
              )
            })
          )}
          <Text color={theme.muted}>↑/↓ select · enter open · esc close</Text>
        </Box>
      ) : null}

      <Box
        ref={viewportRef}
        flexDirection="column"
        flexGrow={1}
        overflow="hidden"
        contentOffsetY={offset}
      >
        <Box ref={contentRef} flexDirection="column" flexShrink={0}>
          {state.status === 'ready' ? (
            <Box flexDirection="column" marginBottom={1}>
              <Text color={theme.muted}>
                signed in as {state.login ?? 'GitHub user'} ·{' '}
                {state.target === 'owner'
                  ? 'Gopendranath'
                  : (state.conversationTitle ?? 'assistant')}
                {state.streaming ? ' · assistant is typing' : ''}
              </Text>
            </Box>
          ) : null}

          <StatusBody state={state} theme={theme} />

          {state.error && state.status !== 'unavailable' && state.status !== 'signed-out' ? (
            <Box marginTop={1}>
              <Text color={ERROR_COLOR}>{state.error}</Text>
            </Box>
          ) : null}
          {state.notice && state.status === 'ready' ? (
            <Box marginTop={1}>
              <Text color={theme.muted}>{state.notice}</Text>
            </Box>
          ) : null}
        </Box>
      </Box>

      {state.status === 'ready' ? (
        <Box flexShrink={0} marginTop={1}>
          <Text color={theme.accent}>› </Text>
          <Text color={theme.ink}>
            {draftTail}
            {composing ? '█' : ''}
          </Text>
          {counter ? <Text color={theme.muted}>{counter}</Text> : null}
        </Box>
      ) : null}
    </Box>
  )
}
