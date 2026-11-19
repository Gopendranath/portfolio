import { Box, Text } from 'ink'
import type { ReactElement } from 'react'
import { principles, profile } from '../../content.ts'
import { theme } from '../theme.ts'

export interface AboutProps {
  readonly offset: number
}

export function About({ offset }: AboutProps): ReactElement {
  return (
    <Box flexDirection="column" overflow="hidden" contentOffsetY={offset}>
      <Text bold color={theme.accent}>
        About
      </Text>

      {profile.about.map((paragraph) => (
        <Box key={paragraph.slice(0, 24)} marginTop={1}>
          <Text>{paragraph}</Text>
        </Box>
      ))}

      <Box marginTop={1} flexDirection="column">
        <Text bold color={theme.accent}>
          Principles
        </Text>
        {principles.map((principle) => (
          <Text key={principle.title}>
            <Text bold>{principle.title}</Text>
            <Text color={theme.muted}> — {principle.body}</Text>
          </Text>
        ))}
      </Box>

      <Box marginTop={1} flexDirection="column">
        <Text bold color={theme.accent}>
          Stack
        </Text>
        {profile.stack.map((group) => (
          <Text key={group.title}>
            <Text color={theme.muted}>{group.title}: </Text>
            {group.items.join(', ')}
          </Text>
        ))}
      </Box>
    </Box>
  )
}
