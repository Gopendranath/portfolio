import { useState } from 'react'
import { sshAccess } from '@/data/site'

const STORAGE_KEY = 'ssh-notice:v1'

function readDismissed(): boolean {
  if (typeof window === 'undefined') {
    return true
  }
  try {
    return window.localStorage.getItem(STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

export function SshNotice() {
  const [visible, setVisible] = useState(() => !readDismissed())
  const [copied, setCopied] = useState(false)

  if (!visible) {
    return null
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(sshAccess.command)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch {
      setCopied(false)
    }
  }

  const dismiss = () => {
    setVisible(false)
    try {
      window.localStorage.setItem(STORAGE_KEY, '1')
    } catch {
      // Storage can be blocked; dismiss for this visit only.
    }
  }

  return (
    <aside
      aria-label="New SSH access"
      className="fixed right-4 bottom-[calc(var(--mobile-dock-space)+1rem)] z-50 w-[min(22rem,calc(100vw-2rem))] border border-accent/50 bg-elevated/95 p-4 shadow-[0_20px_50px_-20px_rgb(0_0_0/0.8)] backdrop-blur animate-page-in lg:right-6 lg:bottom-6"
    >
      <div className="flex items-start justify-between gap-3">
        <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-accent">
          New · SSH access
        </p>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Dismiss SSH announcement"
          className="-mt-1 -mr-1 cursor-target px-1 font-mono text-sm leading-none text-muted transition-colors hover:text-ink"
        >
          ×
        </button>
      </div>

      <p className="mt-3 text-sm text-ink">This portfolio now runs in your terminal too.</p>

      <div className="mt-3 flex items-stretch border border-line bg-canvas">
        <code translate="no" className="min-w-0 flex-1 px-3 py-2 font-mono text-[11px] text-accent">
          {sshAccess.command}
        </code>
        <button
          type="button"
          onClick={() => {
            void copy()
          }}
          aria-label="Copy SSH command"
          className="cursor-target shrink-0 border-l border-line px-3 font-mono text-[9px] uppercase tracking-[0.12em] text-muted transition-colors hover:text-accent"
        >
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>

      <div className="mt-3 flex items-center justify-between gap-3">
        <a
          href={sshAccess.browserUrl}
          target="_blank"
          rel="noreferrer noopener"
          className="font-mono text-[9px] uppercase tracking-[0.14em] text-accent transition-colors hover:text-ink"
        >
          Open in browser
        </a>
        <button
          type="button"
          onClick={dismiss}
          className="cursor-target font-mono text-[9px] uppercase tracking-[0.14em] text-muted transition-colors hover:text-ink"
        >
          Dismiss
        </button>
      </div>
    </aside>
  )
}
