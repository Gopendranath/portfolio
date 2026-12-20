import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import { SshNotice } from '@/components/layout/ssh-notice'

beforeEach(() => {
  window.localStorage.clear()
})

it('copies the SSH command', async () => {
  const user = userEvent.setup()
  const writeText = vi.fn().mockResolvedValue(undefined)
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText },
    configurable: true,
  })

  render(<SshNotice />)
  await user.click(screen.getByRole('button', { name: 'Copy SSH command' }))

  expect(writeText).toHaveBeenCalledWith('ssh ssh.gopendra.is-a.dev')
  expect(await screen.findByText('Copied')).toBeInTheDocument()
})

it('announces SSH access once and stays dismissed', async () => {
  const user = userEvent.setup()
  const first = render(<SshNotice />)

  expect(screen.getByLabelText('New SSH access')).toBeInTheDocument()
  expect(screen.getByText('ssh ssh.gopendra.is-a.dev')).toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Dismiss SSH announcement' }))

  expect(screen.queryByLabelText('New SSH access')).not.toBeInTheDocument()
  expect(window.localStorage.getItem('ssh-notice:v1')).toBe('1')

  first.unmount()
  render(<SshNotice />)
  expect(screen.queryByLabelText('New SSH access')).not.toBeInTheDocument()
})
