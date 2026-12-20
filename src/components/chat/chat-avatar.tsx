import { Avatar } from '@/components/ui/avatar'
import type { ChatProfile } from '@/data/types'

interface ChatAvatarProps {
  profile: ChatProfile
  label?: string
  size?: 'sm' | 'md'
}

export function ChatAvatar({ profile, label, size = 'md' }: ChatAvatarProps) {
  const dimensions = size === 'sm' ? 'size-8' : 'size-10'

  if (label) {
    return (
      <span
        aria-hidden="true"
        className={`relative flex shrink-0 items-center justify-center overflow-hidden border border-line bg-canvas font-mono text-[11px] tracking-[0.02em] text-accent ${dimensions}`}
      >
        {label.replace(/[^a-z0-9]/gi, '').slice(0, 2) || 'GH'}
      </span>
    )
  }

  if (profile.id === 'owner') {
    return (
      <span className={`relative block shrink-0 overflow-hidden border border-line ${dimensions}`}>
        <Avatar alt="" className="size-full" sizes={size === 'sm' ? '32px' : '40px'} />
      </span>
    )
  }

  return (
    <span
      aria-hidden="true"
      className={`relative flex shrink-0 items-center justify-center overflow-hidden border border-line bg-canvas font-mono text-[11px] tracking-[0.02em] text-accent ${dimensions}`}
    >
      AI
    </span>
  )
}
