import { render } from 'ink-testing-library'
import { describe, expect, it } from 'vitest'
import { More } from '../screens/more.tsx'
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

    expect(output).toContain('Terminal')
    expect(output).toContain('Paper')
    expect(output).toContain('Amber')
    expect(output).toContain('Mono')
    expect(output).toMatch(/▸\s*Terminal/)
  })

  it('changes the theme with the arrow keys', async () => {
    const app = frame()
    app.stdin.write('\u001b[C')
    await settle()
    expect(plain(app.lastFrame())).toMatch(/▸\s*Paper/)

    app.stdin.write('\u001b[D')
    await settle()
    expect(plain(app.lastFrame())).toMatch(/▸\s*Terminal/)
  })
})
