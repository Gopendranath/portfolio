import { render } from 'ink-testing-library'
import { describe, expect, it } from 'vitest'
import { Shell } from '../shell.tsx'

describe('Shell', () => {
  it('renders tabs, username, and hints', () => {
    const frame = render(
      <Shell active="home" username="tester" columns={80} rows={24} helpOpen={false}>
        {null}
      </Shell>,
    ).lastFrame()

    expect(frame).toContain('home')
    expect(frame).toContain('projects')
    expect(frame).toContain('about')
    expect(frame).toContain('contact')
    expect(frame).toContain('tester')
    expect(frame).toContain('q quit')
  })
})
