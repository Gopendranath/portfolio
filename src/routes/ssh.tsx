import { createFileRoute } from '@tanstack/react-router'
import type { FormEvent } from 'react'
import { useEffect, useState } from 'react'
import { GitHubIcon } from '@/components/ui/icons'
import { PageHeader } from '@/components/ui/page-header'
import { ChatApiError, chatFetch } from '@/lib/chat/api-client'
import { authClient } from '@/lib/chat/auth-client'
import { pageHead } from '@/lib/seo'
import { normalizeSshPairCode, SSH_PAIR_CODE_ALPHABET } from '@/lib/ssh-pair/code'

export const Route = createFileRoute('/ssh')({
  head: () => {
    const head = pageHead(
      'Link terminal — SSH chat',
      'Pair your SSH terminal with your GitHub account to open the portfolio chat.',
      '/ssh',
    )
    return {
      ...head,
      meta: [...head.meta, { name: 'robots', content: 'noindex,nofollow' }],
    }
  },
  component: SshPairPage,
})

type Status = 'checking' | 'signed-out' | 'ready' | 'submitting' | 'success'

function formatInput(value: string): string {
  const normalized = Array.from(value.toUpperCase())
    .filter((character) => SSH_PAIR_CODE_ALPHABET.includes(character))
    .join('')
    .slice(0, 8)

  return normalized.length > 4 ? `${normalized.slice(0, 4)}-${normalized.slice(4)}` : normalized
}

function errorMessage(error: unknown): string {
  if (error instanceof ChatApiError) {
    if (error.code === 'NOT_FOUND') {
      return 'That code was not found. Check the terminal and try again.'
    }
    if (error.code === 'EXPIRED') {
      return 'That code expired. Start a new pairing in the terminal.'
    }
    if (error.code === 'CONFLICT') {
      return 'That code is already linked to another account. Start a new pairing.'
    }
    if (error.code === 'UNAUTHORIZED') {
      return 'Your session expired. Sign in with GitHub again.'
    }
    return error.message
  }
  return 'Something went wrong. Try again.'
}

export function SshPairPage() {
  const [status, setStatus] = useState<Status>('checking')
  const [token, setToken] = useState<string | null>(null)
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isSigningIn, setIsSigningIn] = useState(false)

  useEffect(() => {
    let active = true

    void authClient.getSession().then(({ data, error: sessionError }) => {
      if (!active) {
        return
      }
      const sessionToken = data?.session?.token
      if (sessionError || !sessionToken) {
        setStatus('signed-out')
        return
      }
      setToken(sessionToken)
      setStatus('ready')
    })

    return () => {
      active = false
    }
  }, [])

  async function signIn(): Promise<void> {
    setIsSigningIn(true)
    setError(null)
    try {
      await authClient.signIn.social({
        provider: 'github',
        callbackURL: `${window.location.origin}/ssh`,
      })
    } finally {
      setIsSigningIn(false)
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    const normalized = normalizeSshPairCode(code)
    if (!normalized || !token || status !== 'ready') {
      return
    }

    setStatus('submitting')
    setError(null)
    try {
      await chatFetch(
        '/api/ssh/pair',
        { method: 'POST', body: JSON.stringify({ code: normalized }) },
        token,
      )
      setStatus('success')
    } catch (submitError) {
      setStatus('ready')
      setError(errorMessage(submitError))
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="SSH / Link"
        title="Link this terminal."
        description="The terminal printed an eight-character code. Sign in with the same GitHub account you use on this site, then enter the code."
      />

      <section
        aria-label="Link SSH terminal"
        className="mt-14 max-w-xl border border-line bg-surface/40 p-6 sm:p-8"
      >
        {status === 'checking' ? (
          <p className="text-sm text-muted">Checking your session…</p>
        ) : null}

        {status === 'signed-out' ? (
          <div className="space-y-5">
            <p className="text-sm leading-relaxed text-muted">
              GitHub sign-in is required. The assistant is limited to accounts at least one year
              old.
            </p>
            <button
              type="button"
              onClick={() => {
                void signIn()
              }}
              disabled={isSigningIn}
              className="inline-flex items-center gap-2 border border-accent bg-accent px-4 py-2.5 font-mono text-[10px] uppercase tracking-[0.16em] text-accent-ink transition-colors hover:bg-ink disabled:cursor-wait disabled:opacity-60"
            >
              <GitHubIcon className="size-4" />
              Continue with GitHub
            </button>
          </div>
        ) : null}

        {status === 'success' ? (
          <div className="space-y-3">
            <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-accent">
              Terminal linked
            </p>
            <p className="text-sm leading-relaxed text-muted">
              Return to your terminal. The chat tab will open automatically.
            </p>
          </div>
        ) : null}

        {status === 'ready' || status === 'submitting' ? (
          <form onSubmit={submit} className="space-y-5">
            <label htmlFor="ssh-pair-code" className="flex flex-col gap-2">
              <span className="font-mono text-[9px] uppercase tracking-[0.18em] text-muted">
                Pairing code
              </span>
              <input
                id="ssh-pair-code"
                value={code}
                onChange={(event) => {
                  setCode(formatInput(event.target.value))
                  setError(null)
                }}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                inputMode="text"
                maxLength={9}
                placeholder="XXXX-XXXX"
                className="w-full max-w-xs border border-line bg-canvas px-4 py-3 font-mono text-lg tracking-[0.18em] text-ink outline-none transition-colors placeholder:text-muted/50 focus:border-accent"
              />
            </label>

            {error ? (
              <p role="alert" className="max-w-sm text-xs leading-relaxed text-red-400">
                {error}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={status === 'submitting' || normalizeSshPairCode(code) === null}
              className="inline-flex items-center gap-2 border border-accent bg-accent px-4 py-2.5 font-mono text-[10px] uppercase tracking-[0.16em] text-accent-ink transition-colors hover:bg-ink disabled:cursor-not-allowed disabled:opacity-50"
            >
              {status === 'submitting' ? 'Linking…' : 'Link this terminal'}
            </button>

            <p className="max-w-md text-xs leading-relaxed text-muted">
              Codes expire after ten minutes. Start a new pairing from the chat tab if this one runs
              out.
            </p>
          </form>
        ) : null}
      </section>
    </div>
  )
}
