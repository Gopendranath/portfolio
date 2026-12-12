import { render } from 'ink-testing-library'
import { describe, expect, it, vi } from 'vitest'
import { App } from '../app.tsx'

const settle = () => new Promise((resolve) => setTimeout(resolve, 20))

describe('App', () => {
  it('navigates screens and quits', async () => {
    const onQuit = vi.fn()
    const app = render(<App username="tester" onQuit={onQuit} />)

    expect(app.lastFrame()).toContain('Gopendranath Sasmal')

    app.stdin.write('\u001b[C')
    await settle()
    expect(app.lastFrame()).toContain('Movie-app-web')

    app.stdin.write('4')
    await settle()
    expect(app.lastFrame()).toContain('gopendranathsasmal7@gmail.com')

    app.stdin.write('?')
    await settle()
    expect(app.lastFrame()).toContain('keys')

    app.stdin.write('?')
    await settle()
    app.stdin.write('q')
    await settle()
    expect(onQuit).toHaveBeenCalledOnce()
  })

  it('ignores oversized pastes', async () => {
    const onQuit = vi.fn()
    const app = render(<App username="tester" onQuit={onQuit} />)
    app.stdin.write('x'.repeat(300))
    await settle()
    expect(onQuit).not.toHaveBeenCalled()
    expect(app.lastFrame()).toContain('Gopendranath Sasmal')
  })

  it('does not scroll the about screen past its content', async () => {
    const app = render(<App username="tester" />)

    app.stdin.write('3')
    await settle()
    for (let index = 0; index < 100; index += 1) {
      app.stdin.write('j')
    }
    await settle()

    expect(app.lastFrame()).toContain('Cloud & DevOps')
  })
})
