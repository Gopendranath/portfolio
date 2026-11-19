import { render } from 'ink-testing-library'
import { describe, expect, it } from 'vitest'
import { profile } from '../../../content.ts'
import { About } from '../about.tsx'
import { Contact } from '../contact.tsx'
import { Home } from '../home.tsx'
import { Projects } from '../projects.tsx'

describe('screens', () => {
  it('home shows identity and availability', () => {
    const frame = render(<Home />).lastFrame()
    expect(frame).toContain(profile.name)
    expect(frame).toContain(profile.availability)
  })

  it('projects lists titles and the selected project', () => {
    const frame = render(<Projects index={0} />).lastFrame()
    expect(frame).toContain('Movie-app-web')
    expect(frame).toContain('A cinematic movie library')
  })

  it('about shows principles and stack', () => {
    const frame = render(<About offset={0} />).lastFrame()
    expect(frame).toContain('Ship end to end')
    expect(frame).toContain('Frontend')
  })

  it('contact shows email and socials', () => {
    const frame = render(<Contact />).lastFrame()
    expect(frame).toContain(profile.email)
    expect(frame).toContain('GitHub')
  })
})
