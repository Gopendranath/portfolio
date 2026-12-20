import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it } from 'vitest'
import { SshNotice } from '@/components/layout/ssh-notice'

beforeEach(() => {
  window.localStorage.clear()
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
