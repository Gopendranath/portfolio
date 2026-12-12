import { Box, Text, useInput } from 'ink'
import type { ReactElement } from 'react'
import { themeList } from '../theme.ts'
import { useTheme } from '../theme-context.tsx'

export function More(): ReactElement {
  const { theme, themeId, cycleTheme } = useTheme()

  useInput((input, key) => {
    if (key.upArrow || input === 'k') {
      cycleTheme(-1)
    } else if (key.downArrow || input === 'j') {
      cycleTheme(1)
    }
  })

  return (
    <Box flexDirection="column" flexShrink={0} paddingY={1}>
      <Text bold color={theme.accent}>
        More
      </Text>
      <Text color={theme.muted}>Tune the terminal. The choice lasts for this session.</Text>

      <Box marginTop={1} flexDirection="column" flexShrink={0}>
        <Text bold color={theme.accent}>
          Appearance
        </Text>
        {themeList.map((entry) => {
          const active = entry.id === themeId
          return (
            <Text key={entry.id}>
              <Text bold={active} color={active ? theme.accent : theme.ink}>
                {active ? '▸ ' : '  '}
                {entry.label}
              </Text>
              <Text color={theme.muted}> — {entry.description}</Text>
            </Text>
          )
        })}
      </Box>

      <Box marginTop={1}>
        <Text color={theme.muted}>↑/↓ change theme · t cycle · ←/→ tabs</Text>
      </Box>
    </Box>
  )
}
