import { ExternalLink } from '@/components/ui/external-link'
import type { ExperienceEntry } from '@/data/types'

interface ExperienceListProps {
  entries: readonly ExperienceEntry[]
}

export function ExperienceList({ entries }: ExperienceListProps) {
  return (
    <ol className="mt-8 space-y-10">
      {entries.map((entry) => (
        <li
          key={`${entry.company}-${entry.role}`}
          className="cursor-target border-l border-line pl-5"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h2 className="text-lg font-medium text-ink">{entry.role}</h2>
            <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-muted">
              {entry.period}
            </span>
          </div>

          <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.14em] text-accent">
            {entry.companyUrl ? (
              <ExternalLink
                href={entry.companyUrl}
                showIcon={false}
                className="transition-colors hover:text-ink"
              >
                {entry.company}
              </ExternalLink>
            ) : (
              entry.company
            )}
            <span className="text-muted"> · {entry.location}</span>
          </p>

          <ul className="mt-4 space-y-2 text-sm leading-relaxed text-muted">
            {entry.highlights.map((highlight) => (
              <li key={highlight} className="flex gap-3">
                <span className="text-accent" aria-hidden="true">
                  -
                </span>
                <span>{highlight}</span>
              </li>
            ))}
          </ul>

          <p className="mt-4 font-mono text-[9px] uppercase tracking-[0.12em] text-muted">
            {entry.stack.join(' · ')}
          </p>
        </li>
      ))}
    </ol>
  )
}
