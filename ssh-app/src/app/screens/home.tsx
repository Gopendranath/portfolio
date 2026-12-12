import { Box, Text } from 'ink'
import type { ReactElement } from 'react'
import { profile } from '../../content.ts'
import { useTheme } from '../theme-context.tsx'
import { formatIstTime } from '../time.ts'

export function Home(): ReactElement {
  const { theme } = useTheme()
  return (
    <Box flexDirection="column">
      <Text bold color={theme.accent}>
        {profile.name}
      </Text>
      <Text color={theme.muted}>
        {profile.role} · {profile.location}
      </Text>

      <Box marginTop={1}>
        <Text color={theme.ink}>{profile.bio}</Text>
      </Box>

      <Box marginTop={1} flexDirection="column">
        <Text>
          <Text color={theme.muted}>status </Text>
          <Text color={theme.accent}>{profile.availability}</Text>
        </Text>
        <Text color={theme.ink}>
          <Text color={theme.muted}>time </Text>
          {formatIstTime(new Date())}
        </Text>
        <Text color={theme.ink}>
          <Text color={theme.muted}>email </Text>
          {profile.email}
        </Text>
      </Box>

      <Box marginTop={1}>
        <Text color={theme.muted}>Explore with ←/→ or 1-6. Press ? for keys.</Text>
      </Box>
    </Box>
  )
}
