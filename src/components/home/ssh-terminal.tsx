import { CopyButton } from '@/components/ui/copy-button'
import { ArrowUpRightIcon } from '@/components/ui/icons'
import { SectionLabel } from '@/components/ui/section-label'
import { sshAccess } from '@/data/site'

interface SshTerminalProps {
  className?: string
}

const facts = [
  'Same projects, about, contact, and AI chat',
  'Five terminal themes',
  'No password, no shell',
] as const

export function SshTerminal({ className = '' }: SshTerminalProps) {
  return (
    <section aria-label="SSH access" className={className}>
      <SectionLabel>SSH access</SectionLabel>

      <div className="mt-8 border border-line bg-surface/40">
        <div className="flex items-center justify-between gap-4 border-b border-line px-4 py-2.5 font-mono text-[9px] uppercase tracking-[0.16em] text-muted">
          <span translate="no">{sshAccess.host}</span>
          <span className="flex items-center gap-2 text-accent">
            <span className="size-1.5 rounded-full bg-accent" aria-hidden="true" />
            online
          </span>
        </div>

        <div className="grid gap-8 p-6 sm:grid-cols-[1.15fr_0.85fr] sm:p-8">
          <div>
            <h2 className="text-xl font-medium tracking-[-0.02em] text-ink">
              The portfolio, in your terminal.
            </h2>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-muted">
              Connect over SSH and explore the site as a terminal app, with keyboard navigation and
              a GitHub-linked assistant.
            </p>

            <div className="mt-5 flex items-center gap-3 border border-line bg-canvas px-4 py-3 font-mono text-xs text-ink sm:text-sm">
              <span className="text-accent" aria-hidden="true">
                $
              </span>
              <code translate="no" className="min-w-0 flex-1">
                {sshAccess.command}
              </code>
              <CopyButton
                value={sshAccess.command}
                ariaLabel="Copy SSH command"
                className="-my-1 border-l border-line pl-3"
              />
            </div>
            <p className="mt-3 text-xs leading-relaxed text-muted">
              First time? Type <span className="font-mono text-accent">yes</span> and press Enter
              when it asks about the host fingerprint.
            </p>
          </div>

          <div className="flex flex-col justify-between gap-6">
            <ul className="space-y-2 font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
              {facts.map((fact) => (
                <li key={fact} className="flex gap-2">
                  <span className="text-accent" aria-hidden="true">
                    +
                  </span>
                  {fact}
                </li>
              ))}
            </ul>

            <a
              href={sshAccess.browserUrl}
              target="_blank"
              rel="noreferrer noopener"
              className="group inline-flex w-fit items-center gap-2 border border-line px-4 py-2.5 font-mono text-[9px] uppercase tracking-[0.14em] text-muted transition-colors hover:border-accent hover:text-accent"
            >
              Open in browser
              <ArrowUpRightIcon className="size-3.5 transition-transform duration-150 ease-out group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
            </a>
          </div>
        </div>
      </div>
    </section>
  )
}
