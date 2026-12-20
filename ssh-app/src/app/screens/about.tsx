import { Box, type DOMElement, Text, useBoxMetrics, useInput } from 'ink'
import { type Dispatch, type ReactElement, type SetStateAction, useRef } from 'react'
import { principles, profile } from '../../content.ts'
import { useTheme } from '../theme-context.tsx'

export interface AboutProps {
  readonly offset: number
  readonly onOffsetChange?: Dispatch<SetStateAction<number>>
  readonly active: boolean
}

export function About({ offset, onOffsetChange, active }: AboutProps): ReactElement {
  const { theme } = useTheme()
  const viewportRef = useRef<DOMElement>(null)
  const contentRef = useRef<DOMElement>(null)
  const viewport = useBoxMetrics(viewportRef)
  const content = useBoxMetrics(contentRef)
  const measured = viewport.hasMeasured && content.hasMeasured
  const maxOffset = measured ? Math.max(0, content.height - viewport.clientHeight) : 0
  const visibleOffset = measured ? Math.min(Math.max(offset, 0), maxOffset) : Math.max(offset, 0)

  useInput(
    (input, key) => {
      if (key.upArrow || input === 'k') {
        onOffsetChange?.((current) => Math.max(0, Math.min(maxOffset, current - 1)))
      } else if (key.downArrow || input === 'j') {
        onOffsetChange?.((current) => Math.min(maxOffset, current + 1))
      }
    },
    { isActive: active },
  )

  return (
    <Box
      ref={viewportRef}
      flexDirection="column"
      flexGrow={1}
      overflow="hidden"
      contentOffsetY={visibleOffset}
    >
      <Box ref={contentRef} flexDirection="column" flexShrink={0}>
        <Text bold color={theme.accent}>
          About
        </Text>

        {profile.about.map((paragraph) => (
          <Box key={paragraph.slice(0, 24)} marginTop={1}>
            <Text color={theme.ink}>{paragraph}</Text>
          </Box>
        ))}

        <Box marginTop={1} flexDirection="column">
          <Text bold color={theme.accent}>
            Principles
          </Text>
          {principles.map((principle) => (
            <Text key={principle.title}>
              <Text bold color={theme.ink}>
                {principle.title}
              </Text>
              <Text color={theme.muted}> — {principle.body}</Text>
            </Text>
          ))}
        </Box>

        <Box marginTop={1} flexDirection="column">
          <Text bold color={theme.accent}>
            Stack
          </Text>
          {profile.stack.map((group) => (
            <Text key={group.title} color={theme.ink}>
              <Text color={theme.muted}>{group.title}: </Text>
              {group.items.join(', ')}
            </Text>
          ))}
        </Box>
      </Box>
    </Box>
  )
}
