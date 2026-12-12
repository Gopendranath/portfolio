import { Box, Text } from 'ink'
import type { ReactElement } from 'react'
import { profile } from '../../content.ts'
import { useTheme } from '../theme-context.tsx'

export function Contact(): ReactElement {
  const { theme } = useTheme()
  return (
    <Box flexDirection="column">
      <Text bold color={theme.accent}>
        Contact
      </Text>
      <Text color={theme.muted}>Open to full-stack roles, product work, and collaborations.</Text>

      <Box marginTop={1} flexDirection="column">
        <Text color={theme.ink}>
          <Text color={theme.muted}>email </Text>
          {profile.email}
        </Text>
        <Text color={theme.ink}>
          <Text color={theme.muted}>location </Text>
          {profile.location}
        </Text>
        <Text color={theme.ink}>
          <Text color={theme.muted}>timezone </Text>
          {profile.timezone}
        </Text>
      </Box>

      <Box marginTop={1} flexDirection="column">
        <Text bold color={theme.accent}>
          Elsewhere
        </Text>
        {profile.socials.map((social) => (
          <Text key={social.id}>
            <Text color={theme.muted}>{social.label}: </Text>
            <Text color={theme.accent}>{social.href}</Text>
          </Text>
        ))}
      </Box>
    </Box>
  )
}
