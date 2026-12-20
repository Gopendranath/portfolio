import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/chat/auth-client', () => ({
  authClient: {
    getSession: vi.fn(),
    signIn: { social: vi.fn() },
  },
}))

vi.mock('@/lib/chat/api-client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/chat/api-client')>()
  return { ...actual, chatFetch: vi.fn() }
})

import { ChatApiError, chatFetch } from '@/lib/chat/api-client'
import { authClient } from '@/lib/chat/auth-client'
import { SshPairPage } from '@/components/ssh/ssh-pair-page'

const mockSession = vi.mocked(authClient.getSession)
const mockSocial = vi.mocked(authClient.signIn.social)
const mockFetch = vi.mocked(chatFetch)

function signedIn(token = 'session-token') {
  mockSession.mockResolvedValue({
    data: { session: { token } },
    error: null,
  } as never)
}

function signedOut() {
  mockSession.mockResolvedValue({ data: null, error: null } as never)
}

beforeEach(() => {
  mockSession.mockReset()
  mockSocial.mockReset().mockResolvedValue({ data: null, error: null } as never)
  mockFetch.mockReset().mockResolvedValue({ ok: true })
})

describe('SSH pairing page', () => {
  it('starts GitHub sign-in when signed out', async () => {
    signedOut()
    render(<SshPairPage />)

    const button = await screen.findByRole('button', { name: /continue with github/i })
    await userEvent.click(button)

    expect(mockSocial).toHaveBeenCalledWith({
      provider: 'github',
      callbackURL: `${window.location.origin}/ssh`,
    })
  })

  it('normalizes the code and submits it with the session token', async () => {
    signedIn('session-token')
    render(<SshPairPage />)

    const input = await screen.findByLabelText(/pairing code/i)
    await userEvent.type(input, 'abcd-efgh')
    expect(input).toHaveValue('ABCD-EFGH')

    await userEvent.click(screen.getByRole('button', { name: /link this terminal/i }))

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith(
        '/api/ssh/pair',
        { method: 'POST', body: JSON.stringify({ code: 'ABCDEFGH' }) },
        'session-token',
      )
    })
    expect(await screen.findByText(/terminal linked/i)).toBeInTheDocument()
  })

  it.each([
    [404, 'NOT_FOUND', /code was not found/i],
    [410, 'EXPIRED', /code expired/i],
    [409, 'CONFLICT', /already linked/i],
  ])('shows the API error for status %i', async (status, code, message) => {
    signedIn()
    mockFetch.mockRejectedValueOnce(
      new ChatApiError({ error: { code, message: 'server message', retryable: false } }, status),
    )
    render(<SshPairPage />)

    const input = await screen.findByLabelText(/pairing code/i)
    await userEvent.type(input, 'abcd-efgh')
    await userEvent.click(screen.getByRole('button', { name: /link this terminal/i }))

    expect(await screen.findByText(message)).toBeInTheDocument()
    expect(input).toBeEnabled()
  })
})
