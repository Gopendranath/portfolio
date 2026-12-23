import { Text } from 'ink'
import { render } from 'ink-testing-library'
import { describe, expect, it } from 'vitest'
import { Shell } from '../shell.tsx'
import { terminalFits } from '../theme.ts'
import { ThemeProvider } from '../theme-context.tsx'

const ANSI = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g')

function renderShell(columns = 80, rows = 24) {
  return render(
    <ThemeProvider>
      <Shell active="about" username="tester" columns={columns} rows={rows} helpOpen={false}>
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

  it('accepts phone portrait and landscape dimensions', () => {
    expect(terminalFits(46, 38)).toBe(true)
    expect(terminalFits(105, 16)).toBe(true)
    expect(terminalFits(39, 38)).toBe(false)
  })

  it('keeps every line inside a phone-width terminal', () => {
    const frame = (renderShell(46).lastFrame() ?? '').replace(ANSI, '')
    const lines = frame.split('\n')

    expect(frame).toContain('[ about ]')
    expect(frame).toContain('home')
    expect(frame).toContain('more')
    for (const line of lines) {
      expect(line.length).toBeLessThanOrEqual(46)
    }
  })

  it('stays within a short landscape terminal', () => {
    const frame = (renderShell(105, 16).lastFrame() ?? '').replace(ANSI, '')
    const lines = frame.split('\n')

    expect(frame).toContain('[ about ]')
    expect(lines.length).toBeLessThanOrEqual(16)
    for (const line of lines) {
      expect(line.length).toBeLessThanOrEqual(105)
    }
  })

  it('pads every screen evenly inside the frame', () => {
    const app = render(
      <ThemeProvider>
        <Shell active="about" username="tester" columns={80} rows={24} helpOpen={false}>
          <Text>body</Text>
        </Shell>
      </ThemeProvider>,
    )
    const frame = (app.lastFrame() ?? '').replace(ANSI, '')
    const lines = frame.split('\n')
    const top = lines.findIndex((line) => line.includes('┌'))
    const bottom = lines.findIndex((line) => line.includes('└'))

    expect(top).toBeGreaterThan(-1)
    expect(bottom).toBeGreaterThan(top)

    const padded = lines.slice(top + 1, bottom)
    const blank = (padded[0] ?? '').trimStart()
    const content = (padded[1] ?? '').trimStart()

    expect(lines[0]?.trim()).toBe('')
    expect(lines.at(-1)?.trim()).toBe('')
    expect(lines[top]?.startsWith('  ┌')).toBe(true)
    expect(blank.startsWith('│  ')).toBe(true)
    expect(blank.endsWith('  │')).toBe(true)
    expect(blank.slice(3, -3).trim()).toBe('')
    expect(content).toContain('body')
    expect(content.startsWith('│  ')).toBe(true)
    expect(content.endsWith('  │')).toBe(true)
  })
})
