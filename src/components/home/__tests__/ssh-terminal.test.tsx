import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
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

it('copies the SSH command', async () => {
  const user = userEvent.setup()
  const writeText = vi.fn().mockResolvedValue(undefined)
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText },
    configurable: true,
  })

  render(<SshTerminal />)
  await user.click(screen.getByRole('button', { name: 'Copy SSH command' }))

  expect(writeText).toHaveBeenCalledWith(sshAccess.command)
  expect(await screen.findByText('Copied')).toBeInTheDocument()
})
