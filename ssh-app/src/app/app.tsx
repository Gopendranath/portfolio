import { Box, Text, useApp, useInput, useWindowSize } from 'ink'
import { useState } from 'react'
import type { ReactElement } from 'react'
import { projects } from '../content.ts'
import { About } from './screens/about.tsx'
import { Contact } from './screens/contact.tsx'
import { Home } from './screens/home.tsx'
import { Projects } from './screens/projects.tsx'
import { MIN_COLUMNS, MIN_ROWS, Shell, type ScreenId } from './shell.tsx'
import { theme } from './theme.ts'

export interface AppProps {
  readonly username: string
  readonly onQuit?: () => void
}

const SCREENS: readonly ScreenId[] = ['home', 'projects', 'about', 'contact']
const MAX_PASTE = 256

function Help(): ReactElement {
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
        <Text color={theme.muted}>←/→ or 1-4  </Text>switch screens
      </Text>
      <Text>
        <Text color={theme.muted}>↑/↓ or j/k  </Text>move / scroll
      </Text>
      <Text>
        <Text color={theme.muted}>?            </Text>toggle help
      </Text>
      <Text>
        <Text color={theme.muted}>q / Ctrl+C   </Text>quit
      </Text>
    </Box>
  )
}

function TooSmall({ columns, rows }: { columns: number; rows: number }): ReactElement {
  return (
    <Box
      flexDirection="column"
      width={Math.max(columns, 1)}
      height={Math.max(rows, 1)}
      alignItems="center"
      justifyContent="center"
    >
      <Text color={theme.accent}>Terminal too small</Text>
      <Text color={theme.muted}>
        Need {MIN_COLUMNS}x{MIN_ROWS}; this is {columns}x{rows}. Resize or press q.
      </Text>
    </Box>
  )
}

export function App({ username, onQuit }: AppProps): ReactElement {
  const { exit } = useApp()
  const { columns, rows } = useWindowSize()
  const [screen, setScreen] = useState<ScreenId>('home')
  const [projectIndex, setProjectIndex] = useState(0)
  const [aboutOffset, setAboutOffset] = useState(0)
  const [helpOpen, setHelpOpen] = useState(false)

  const quit = (): void => {
    if (onQuit) {
      onQuit()
      return
    }
    exit()
  }

  const moveScreen = (delta: number): void => {
    setScreen((current) => {
      const index = SCREENS.indexOf(current)
      return SCREENS[(index + delta + SCREENS.length) % SCREENS.length] ?? 'home'
    })
  }

  useInput((input, key) => {
    if (input.length > MAX_PASTE) {
      return
    }

    if ((key.ctrl && input === 'c') || input === 'q') {
      quit()
      return
    }

    if (input === '?') {
      setHelpOpen((open) => !open)
      return
    }

    if (helpOpen) {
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
    if (/^[1-4]$/.test(input)) {
      setScreen(SCREENS[Number(input) - 1] ?? 'home')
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
    view = <About offset={aboutOffset} />
  } else if (screen === 'contact') {
    view = <Contact />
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
    >
      {view}
    </Shell>
  )
}
