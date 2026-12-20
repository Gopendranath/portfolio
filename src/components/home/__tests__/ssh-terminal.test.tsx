import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { SshTerminal } from '@/components/home/ssh-terminal'
import { sshAccess } from '@/data/site'

it('shows the SSH command, the yes hint, and a browser option', () => {
  render(<SshTerminal />)

  expect(screen.getByRole('region', { name: 'SSH access' })).toBeInTheDocument()
  expect(screen.getByText(sshAccess.command)).toBeInTheDocument()
  expect(screen.getByText(/press Enter/)).toBeInTheDocument()
  expect(screen.getByRole('link', { name: /Open in browser/ })).toHaveAttribute(
    'href',
    sshAccess.browserUrl,
  )
})
