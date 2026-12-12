import { Box, Text } from 'ink'
import type { ReactElement, ReactNode } from 'react'
import { MIN_COLUMNS, MIN_ROWS } from './theme.ts'
import { useTheme } from './theme-context.tsx'

export type ScreenId = 'home' | 'projects' | 'about' | 'contact' | 'chat' | 'more'

export interface ShellProps {
  readonly active: ScreenId
  readonly username: string
  readonly columns: number
  readonly rows: number
  readonly helpOpen: boolean
  readonly hint?: string
  readonly children: ReactNode
}

const TABS: ReadonlyArray<{ id: ScreenId; label: string }> = [
  { id: 'home', label: 'home' },
  { id: 'projects', label: 'projects' },
  { id: 'about', label: 'about' },
  { id: 'contact', label: 'contact' },
  { id: 'chat', label: 'chat' },
  { id: 'more', label: 'more' },
]

export function Shell(props: ShellProps): ReactElement {
  const { theme } = useTheme()
  const width = Math.max(props.columns, MIN_COLUMNS)
  // Keep the extra vertical breathing room only when the terminal can spare it.
  const paddingY = props.rows >= MIN_ROWS + 2 ? 1 : 0

  return (
    <Box
      flexDirection="column"
      width={width}
      height={props.rows}
      paddingX={2}
      paddingY={paddingY}
      backgroundColor={theme.canvas}
    >
      <Box justifyContent="space-between">
        <Text>
          <Text bold color={theme.accent}>
            GOPENDRA
          </Text>
          <Text color={theme.muted}> / full-stack developer</Text>
        </Text>
        <Text color={theme.muted}>available for work</Text>
      </Box>

      <Box marginTop={1}>
        {TABS.map((tab) => (
          <Box key={tab.id} marginRight={1}>
            <Text
              color={props.active === tab.id ? theme.accent : theme.muted}
              bold={props.active === tab.id}
            >
              {props.active === tab.id ? `[ ${tab.label} ]` : `  ${tab.label}  `}
            </Text>
          </Box>
        ))}
      </Box>

      <Box
        flexDirection="column"
        flexGrow={1}
        marginTop={1}
        borderStyle="single"
        borderColor={theme.line}
        paddingX={2}
        paddingY={1}
        overflow="hidden"
      >
        {props.children}
      </Box>

      <Box justifyContent="space-between" marginTop={1}>
        <Text color={theme.muted}>
          {props.helpOpen
            ? '? close help · q quit'
            : (props.hint ?? '←→ tabs · ↑↓ move · ? help · q quit')}
        </Text>
        <Text color={theme.muted}>ssh as {props.username}</Text>
      </Box>
    </Box>
  )
}

export { MIN_COLUMNS, MIN_ROWS }
