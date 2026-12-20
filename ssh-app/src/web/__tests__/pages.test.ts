import { describe, expect, it } from 'vitest'
import { landingPage, terminalPage } from '../pages.ts'

describe('web pages', () => {
  it('landing explains SSH, the yes prompt, Git Bash, and the browser option', () => {
    const html = landingPage()

    expect(html).toContain('ssh ssh.gopendra.is-a.dev')
    expect(html).toContain('yes')
    expect(html).toContain('Git Bash')
    expect(html).toContain('href="/terminal"')
    expect(html).toContain('Open terminal in browser')
  })

  it('terminal page mounts xterm and its bundle', () => {
    const html = terminalPage()

    expect(html).toContain('id="terminal"')
    expect(html).toContain('/terminal.css')
    expect(html).toContain('/terminal.js')
    expect(html).toContain('id="reconnect"')
  })
})
