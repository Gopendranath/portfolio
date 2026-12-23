import { Box, Text } from 'ink'
import type { ReactElement } from 'react'
import { projects } from '../../content.ts'
import { useTheme } from '../theme-context.tsx'

export interface ProjectsProps {
  readonly index: number
  readonly columns: number
}

const LIST_WIDTH = 26

export function Projects({ index, columns }: ProjectsProps): ReactElement | null {
  const { theme } = useTheme()
  const safeIndex = Math.min(Math.max(index, 0), projects.length - 1)
  const selected = projects[safeIndex]

  if (selected === undefined) {
    return null
  }

  const stacked = columns < 60

  return (
    <Box flexDirection={stacked ? 'column' : 'row'}>
      <Box
        flexDirection="column"
        width={stacked ? undefined : LIST_WIDTH}
        marginRight={stacked ? 0 : 2}
      >
        <Text color={theme.muted}>SELECTED WORK</Text>
        {projects.map((project, projectIndex) => {
          const active = projectIndex === safeIndex
          return (
            <Text key={project.slug} bold={active} color={active ? theme.accent : theme.ink}>
              {active ? '▸ ' : '  '}
              {project.title}
            </Text>
          )
        })}
      </Box>

      <Box flexDirection="column" flexGrow={1} marginTop={stacked ? 1 : 0}>
        <Text bold color={theme.accent}>
          {selected.title}
        </Text>
        <Text color={theme.muted}>
          {selected.year} · {selected.stack.join(' · ')}
        </Text>
        <Box marginTop={1}>
          <Text color={theme.ink}>{selected.summary}</Text>
        </Box>
        <Box marginTop={1} flexDirection="column">
          {selected.links.map((link) => (
            <Text key={link.label} wrap="hard">
              <Text color={theme.muted}>{link.label}: </Text>
              <Text color={theme.accent}>{link.href}</Text>
            </Text>
          ))}
        </Box>
      </Box>
    </Box>
  )
}
