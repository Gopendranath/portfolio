import { Text, useInput } from 'ink'
import { render } from 'ink-testing-library'
import { describe, expect, it } from 'vitest'
import { Home } from '../screens/home.tsx'
import { THEME_IDS, themes } from '../theme.ts'
import { ThemeProvider, useTheme } from '../theme-context.tsx'

const settle = () => new Promise((resolve) => setTimeout(resolve, 20))

function Probe() {
  const { themeId, theme, cycleTheme } = useTheme()
  useInput((input) => {
    if (input === 'c') {
      cycleTheme()
    }
  })
  return (
    <Text>
      {themeId}:{theme.ink ?? 'inherit'}
    </Text>
  )
}

describe('ThemeProvider', () => {
  it('starts with the terminal default palette and cycles through every palette', async () => {
    const app = render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    )

    expect(app.lastFrame()).toContain('default:inherit')
    app.stdin.write('c')
    await settle()
    expect(app.lastFrame()).toContain('terminal:#f2f4f3')
    app.stdin.write('c')
    await settle()
    expect(app.lastFrame()).toContain('paper:#1c1a16')
    app.stdin.write('c')
    await settle()
    expect(app.lastFrame()).toContain('amber:#f7e8cd')
    app.stdin.write('c')
    await settle()
    expect(app.lastFrame()).toContain('mono:#e8e8e8')
    app.stdin.write('c')
    await settle()
    expect(app.lastFrame()).toContain('default:inherit')
  })

  it('inherits the terminal foreground and background in the default theme', () => {
    expect(themes.default.canvas).toBeUndefined()
    expect(themes.default.surface).toBeUndefined()
    expect(themes.default.elevated).toBeUndefined()
    expect(themes.default.ink).toBeUndefined()
    expect(themes.default.accentInk).toBeUndefined()
  })

  it('defines every color key in every palette', () => {
    const keys = Object.keys(themes.terminal).sort()
    for (const themeId of THEME_IDS) {
      expect(Object.keys(themes[themeId]).sort()).toEqual(keys)
    }
  })

  it('uses the paper ink foreground for body text', () => {
    const app = render(
      <ThemeProvider initialTheme="paper">
        <Home />
      </ThemeProvider>,
    )
    const frame = app.lastFrame() ?? ''

    expect(frame).toContain('\u001b[38;2;28;26;22m')
  })
})
