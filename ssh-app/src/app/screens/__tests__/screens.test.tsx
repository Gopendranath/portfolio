import { render } from 'ink-testing-library'
import type { ReactElement } from 'react'
import { describe, expect, it } from 'vitest'
import { profile } from '../../../content.ts'
import { ThemeProvider } from '../../theme-context.tsx'
import { About } from '../about.tsx'
import { Contact } from '../contact.tsx'
import { Home } from '../home.tsx'
import { Projects } from '../projects.tsx'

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
    const frame = renderScreen(<Projects index={0} />).lastFrame()
    expect(frame).toContain('Movie-app-web')
    expect(frame).toContain('A cinematic movie library')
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
