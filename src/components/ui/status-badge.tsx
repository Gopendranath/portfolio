interface StatusBadgeProps {
  label: string
  className?: string
  iconClassName?: string
}

export function StatusBadge({ label, className = '', iconClassName = 'size-2' }: StatusBadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-2 whitespace-nowrap font-mono text-[11px] tracking-[0.02em] text-ink ${className}`}
    >
      <span className={`shrink-0 rounded-full bg-accent ${iconClassName}`} aria-hidden="true" />
      {label}
    </span>
  )
}
