import { render } from 'ink-testing-library'
import { describe, expect, it } from 'vitest'
import { More } from '../screens/more.tsx'
import { Shell } from '../shell.tsx'
import { ThemeProvider } from '../theme-context.tsx'

const settle = () => new Promise((resolve) => setTimeout(resolve, 20))
const ANSI = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g')

function plain(value: string | undefined): string {
  return value?.replace(ANSI, '') ?? ''
}

function frame() {
  return render(
    <ThemeProvider>
      <More />
    </ThemeProvider>,
  )
}

describe('More screen', () => {
  it('lists every theme and marks the active one', () => {
    const app = frame()
    const output = app.lastFrame() ?? ''

    expect(output).toContain('Default')
    expect(output).toContain('Terminal')
    expect(output).toContain('Paper')
    expect(output).toContain('Amber')
    expect(output).toContain('Mono')
    expect(output).toMatch(/▸\s*Default/)
  })

  it('changes the theme with the up and down arrows', async () => {
    const app = frame()
    app.stdin.write('\u001b[B')
    await settle()
    expect(plain(app.lastFrame())).toMatch(/▸\s*Terminal/)

    app.stdin.write('\u001b[A')
    await settle()
    expect(plain(app.lastFrame())).toMatch(/▸\s*Default/)
  })

  it('leaves the left and right arrows for tab navigation', async () => {
    const app = frame()
    app.stdin.write('\u001b[C')
    await settle()
    expect(plain(app.lastFrame())).toMatch(/▸\s*Default/)
  })

  it('fits every theme at the minimum terminal size', () => {
    const app = render(
      <ThemeProvider>
        <Shell active="more" username="tester" columns={70} rows={20} helpOpen={false}>
          <More />
        </Shell>
      </ThemeProvider>,
    )
    const output = plain(app.lastFrame())

    expect(output).toContain('Mono')
    expect(output).toContain('change theme')
  })
})
