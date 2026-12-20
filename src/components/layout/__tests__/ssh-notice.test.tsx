import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { SshNotice } from '@/components/layout/ssh-notice'

afterEach(() => {
  vi.useRealTimers()
})

it('shows on every mount, copies the command, and dismisses', async () => {
  const user = userEvent.setup()
  const writeText = vi.fn().mockResolvedValue(undefined)
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText },
    configurable: true,
  })

  const first = render(<SshNotice />)
  expect(screen.getByLabelText('New SSH access')).toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Copy SSH command' }))
  expect(writeText).toHaveBeenCalledWith('ssh ssh.gopendra.is-a.dev')
  expect(await screen.findByText('Copied')).toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Dismiss SSH announcement' }))
  expect(screen.queryByLabelText('New SSH access')).not.toBeInTheDocument()

  first.unmount()
  render(<SshNotice />)
  expect(screen.getByLabelText('New SSH access')).toBeInTheDocument()
})

it('hides itself after twenty seconds', () => {
  vi.useFakeTimers()
  render(<SshNotice />)
  expect(screen.getByLabelText('New SSH access')).toBeInTheDocument()

  act(() => {
    vi.advanceTimersByTime(20_000)
  })

  expect(screen.queryByLabelText('New SSH access')).not.toBeInTheDocument()
})
