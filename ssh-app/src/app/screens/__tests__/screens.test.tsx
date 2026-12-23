import { Box } from 'ink'
import { render } from 'ink-testing-library'
import type { ReactElement } from 'react'
import { describe, expect, it } from 'vitest'
import { profile } from '../../../content.ts'
import { ThemeProvider } from '../../theme-context.tsx'
import { About } from '../about.tsx'
import { Contact } from '../contact.tsx'
import { Home } from '../home.tsx'
import { Projects } from '../projects.tsx'

const ANSI = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g')

function renderScreen(node: ReactElement) {
  return render(<ThemeProvider>{node}</ThemeProvider>)
}

describe('screens', () => {
  it('home shows identity and availability', () => {
    const frame = renderScreen(<Home />).lastFrame()
    expect(frame).toContain(profile.name)
    expect(frame).toContain(profile.availability)
  })

  it('projects lists titles and the selected project', () => {
    const frame = renderScreen(<Projects index={0} columns={100} />).lastFrame()
    expect(frame).toContain('Movie-app-web')
    expect(frame).toContain('A cinematic movie library')
  })

  it('projects stack the list above the details on narrow screens', () => {
    const frame =
      renderScreen(
        <Box width={40}>
          <Projects index={0} columns={46} />
        </Box>,
      ).lastFrame() ?? ''
    const lines = frame.replace(ANSI, '').split('\n')
    const listLine = lines.findIndex((line) => line.includes('SELECTED WORK'))
    const detailLine = lines.findIndex((line) => line.includes('A cinematic movie library'))

    expect(listLine).toBeGreaterThan(-1)
    expect(detailLine).toBeGreaterThan(listLine)
    for (const line of lines) {
      expect(line.length, JSON.stringify(line)).toBeLessThanOrEqual(40)
    }
  })

  it('about shows principles and stack', () => {
    const frame = renderScreen(<About offset={0} active />).lastFrame()
    expect(frame).toContain('Ship end to end')
    expect(frame).toContain('Frontend')
  })

  it('contact shows email and socials', () => {
    const frame = renderScreen(<Contact />).lastFrame()
    expect(frame).toContain(profile.email)
    expect(frame).toContain('GitHub')
  })
})
