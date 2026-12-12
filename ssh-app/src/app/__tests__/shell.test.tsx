import { render } from 'ink-testing-library'
import { describe, expect, it } from 'vitest'
import { Shell } from '../shell.tsx'
import { ThemeProvider } from '../theme-context.tsx'

function renderShell(columns = 80) {
  return render(
    <ThemeProvider>
      <Shell active="about" username="tester" columns={columns} rows={24} helpOpen={false}>
        {null}
      </Shell>
    </ThemeProvider>,
  )
}

describe('Shell', () => {
  it('renders six tabs, username, and hints', () => {
    const frame = renderShell().lastFrame() ?? ''

    expect(frame).toContain('home')
    expect(frame).toContain('projects')
    expect(frame).toContain('about')
    expect(frame).toContain('contact')
    expect(frame).toContain('chat')
    expect(frame).toContain('more')
    expect(frame).toContain('tester')
    expect(frame).toContain('q quit')
    expect(frame).toContain('[ about ]')
  })

  it('fits the tabs at the minimum width', () => {
    const frame = renderShell(70).lastFrame() ?? ''

    expect(frame).toContain('[ about ]')
    expect(frame).toContain('more')
    expect(frame).not.toContain('Terminal too small')
  })
})
