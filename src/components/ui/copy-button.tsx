import { useState } from 'react'

interface CopyButtonProps {
  value: string
  ariaLabel?: string
  className?: string
}

const baseClassName =
  'cursor-target shrink-0 font-mono text-[9px] uppercase tracking-[0.12em] text-muted transition-colors hover:text-accent'

export function CopyButton({
  value,
  ariaLabel = 'Copy to clipboard',
  className = '',
}: CopyButtonProps) {
  const [copied, setCopied] = useState(false)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch {
      setCopied(false)
    }
  }

  return (
    <button
      type="button"
      onClick={() => {
        void copy()
      }}
      aria-label={ariaLabel}
      className={`${baseClassName} ${className}`.trim()}
    >
      {copied ? 'Copied' : 'Copy'}
    </button>
  )
}
