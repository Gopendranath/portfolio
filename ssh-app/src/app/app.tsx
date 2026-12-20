import { Box, type Key, Text, useApp, useInput, useWindowSize } from 'ink'
import type { ReactElement } from 'react'
import { useEffect, useState } from 'react'
import { type ChatAppConfig, DEFAULT_CHAT_APP_CONFIG } from '../chat/config.ts'
import { useChat } from '../chat/use-chat.ts'
import { projects } from '../content.ts'
import { About } from './screens/about.tsx'
import { Chat } from './screens/chat.tsx'
import { Contact } from './screens/contact.tsx'
import { Home } from './screens/home.tsx'
import { More } from './screens/more.tsx'
import { Projects } from './screens/projects.tsx'
import { MIN_COLUMNS, MIN_ROWS, type ScreenId, Shell } from './shell.tsx'
import { ThemeProvider, useTheme } from './theme-context.tsx'

export interface AppProps {
  readonly username: string
  readonly onQuit?: () => void
  readonly chat?: ChatAppConfig
}

const SCREENS: readonly ScreenId[] = ['home', 'projects', 'about', 'contact', 'chat', 'more']
const MAX_PASTE = 256

function isDraftInput(input: string, key: Key): boolean {
  if (
    key.ctrl ||
    key.meta ||
    key.escape ||
    key.return ||
    key.tab ||
    key.backspace ||
    key.delete ||
    key.upArrow ||
    key.downArrow ||
    key.leftArrow ||
    key.rightArrow ||
    key.pageUp ||
    key.pageDown
  ) {
    return false
  }

  if (!input) {
    return false
  }

  return Array.from(input).every((character) => {
    const code = character.codePointAt(0) ?? 0
    return code >= 32 && code !== 127
  })
}

function Help(): ReactElement {
  const { theme } = useTheme()
  return (
    <Box
      flexDirection="column"
      borderStyle="round"
      borderColor={theme.accent}
      paddingX={1}
      paddingY={0}
    >
      <Text bold color={theme.accent}>
        keys
      </Text>
      <Text>
        <Text color={theme.muted}>←/→ or 1-6 </Text>
        <Text color={theme.ink}>switch screens</Text>
      </Text>
      <Text>
        <Text color={theme.muted}>↑/↓ or j/k </Text>
        <Text color={theme.ink}>move / scroll</Text>
      </Text>
      <Text>
        <Text color={theme.muted}>t </Text>
        <Text color={theme.ink}>theme</Text>
      </Text>
      <Text>
        <Text color={theme.muted}>type </Text>
        <Text color={theme.ink}>write in chat</Text>
      </Text>
      <Text>
        <Text color={theme.muted}>tab / pgup </Text>
        <Text color={theme.ink}>switch who / history</Text>
      </Text>
      <Text>
        <Text color={theme.muted}>enter / i </Text>
        <Text color={theme.ink}>link or focus chat</Text>
      </Text>
      <Text>
        <Text color={theme.muted}>esc </Text>
        <Text color={theme.ink}>stop or leave input</Text>
      </Text>
      <Text>
        <Text color={theme.muted}>? </Text>
        <Text color={theme.ink}>toggle help</Text>
      </Text>
      <Text>
        <Text color={theme.muted}>Ctrl+C </Text>
        <Text color={theme.ink}>quit</Text>
      </Text>
    </Box>
  )
}

function TooSmall({ columns, rows }: { columns: number; rows: number }): ReactElement {
  const { theme } = useTheme()
  return (
    <Box
      flexDirection="column"
      width={Math.max(columns, 1)}
      height={Math.max(rows, 1)}
      alignItems="center"
      justifyContent="center"
      backgroundColor={theme.canvas}
    >
      <Text color={theme.accent}>Terminal too small</Text>
      <Text color={theme.muted}>
        Need {MIN_COLUMNS}x{MIN_ROWS}; this is {columns}x{rows}. Resize or press q.
      </Text>
    </Box>
  )
}

function AppBody({ username, onQuit, chat = DEFAULT_CHAT_APP_CONFIG }: AppProps): ReactElement {
  const { exit } = useApp()
  const { columns, rows } = useWindowSize()
  const { cycleTheme } = useTheme()
  const controller = useChat(chat)
  const chatState = controller.getState()
  const [screen, setScreen] = useState<ScreenId>('home')
  const [projectIndex, setProjectIndex] = useState(0)
  const [aboutOffset, setAboutOffset] = useState(0)
  const [helpOpen, setHelpOpen] = useState(false)
  const [chatComposing, setChatComposing] = useState(false)
  const chatReady = chatState.status === 'ready'

  useEffect(() => {
    if (!chatReady) {
      setChatComposing(false)
    }
  }, [chatReady])

  const chatHint = (() => {
    if (screen !== 'chat') {
      return undefined
    }
    if (chatState.status === 'pairing') {
      return 'esc cancel · waiting for github'
    }
    if (chatState.status === 'linking') {
      return 'checking access…'
    }
    if (chatState.status === 'signed-out') {
      return 'enter link terminal · q quit'
    }
    if (chatState.status === 'locked') {
      return 'r retry · a link another account'
    }
    if (chatState.status === 'ready') {
      return chatComposing
        ? 'enter send · esc stop/back · ↑↓ scroll'
        : 'type to write · tab who · pgup history · ctrl+c quit'
    }
    return undefined
  })()

  const quit = (): void => {
    if (onQuit) {
      onQuit()
      return
    }
    exit()
  }

  const moveScreen = (delta: number): void => {
    setChatComposing(false)
    setScreen((current) => {
      const index = SCREENS.indexOf(current)
      return SCREENS[(index + delta + SCREENS.length) % SCREENS.length] ?? 'home'
    })
  }

  useInput((input, key) => {
    if (input.length > MAX_PASTE) {
      return
    }

    if (key.ctrl && input === 'c') {
      quit()
      return
    }

    if (helpOpen) {
      if (input === '?') {
        setHelpOpen(false)
      }
      return
    }

    if (screen === 'chat' && chatComposing && chatReady) {
      return
    }

    if (screen === 'chat' && chatState.historyOpen) {
      if (key.upArrow) {
        controller.moveHistory(-1)
      } else if (key.downArrow) {
        controller.moveHistory(1)
      } else if (key.return) {
        controller.selectHistory()
      } else if (key.escape) {
        controller.closeHistory()
      }
      return
    }

    if (screen === 'chat' && chatReady && !chatComposing) {
      if (key.tab) {
        controller.switchTarget()
        return
      }
      if (key.pageUp && chatState.target === 'assistant') {
        controller.openHistory()
        return
      }
    }

    if (screen === 'chat' && chatReady && isDraftInput(input, key)) {
      setChatComposing(true)
      controller.setDraft(input)
      return
    }

    if (input === 'q') {
      quit()
      return
    }

    if (input === '?') {
      setChatComposing(false)
      setHelpOpen(true)
      return
    }

    if (input === 't') {
      cycleTheme()
      return
    }

    if (key.leftArrow || input === 'h') {
      moveScreen(-1)
      return
    }
    if (key.rightArrow || input === 'l') {
      moveScreen(1)
      return
    }
    if (/^[1-6]$/.test(input)) {
      setChatComposing(false)
      setScreen(SCREENS[Number(input) - 1] ?? 'home')
      return
    }

    if (screen === 'chat') {
      if (key.return || input === 'i') {
        if (chatState.status === 'signed-out') {
          controller.beginPairing()
        } else if (chatState.status === 'ready') {
          setChatComposing(true)
        } else if (chatState.status === 'locked') {
          controller.reload()
        }
        return
      }
      if (input === 'a') {
        controller.beginPairing()
        return
      }
      if (input === 'r') {
        controller.reload()
      }
      return
    }

    if (screen === 'projects') {
      if (key.upArrow || input === 'k') {
        setProjectIndex((index) => Math.max(0, index - 1))
      } else if (key.downArrow || input === 'j') {
        setProjectIndex((index) => Math.min(projects.length - 1, index + 1))
      }
      return
    }

    if (screen === 'about') {
      if (key.upArrow || input === 'k') {
        setAboutOffset((offset) => Math.max(0, offset - 1))
      } else if (key.downArrow || input === 'j') {
        setAboutOffset((offset) => offset + 1)
      }
    }
  })

  if (columns < MIN_COLUMNS || rows < MIN_ROWS) {
    return <TooSmall columns={columns} rows={rows} />
  }

  let view: ReactElement
  if (helpOpen) {
    view = <Help />
  } else if (screen === 'projects') {
    view = <Projects index={projectIndex} />
  } else if (screen === 'about') {
    view = <About offset={aboutOffset} onOffsetChange={setAboutOffset} />
  } else if (screen === 'contact') {
    view = <Contact />
  } else if (screen === 'chat') {
    view = (
      <Chat
        chat={controller}
        composing={chatComposing && chatReady}
        setComposing={setChatComposing}
        active={!helpOpen}
        columns={columns}
      />
    )
  } else if (screen === 'more') {
    view = <More />
  } else {
    view = <Home />
  }

  return (
    <Shell
      active={screen}
      username={username}
      columns={columns}
      rows={rows}
      helpOpen={helpOpen}
      hint={chatHint}
    >
      {view}
    </Shell>
  )
}

export function App({ username, onQuit, chat = DEFAULT_CHAT_APP_CONFIG }: AppProps): ReactElement {
  return (
    <ThemeProvider>
      <AppBody username={username} onQuit={onQuit} chat={chat} />
    </ThemeProvider>
  )
}
