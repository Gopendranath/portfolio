import { createFileRoute } from '@tanstack/react-router'
import { ExperienceList } from '@/components/about/experience-list'
import { StackList } from '@/components/about/stack-list'
import { ExternalLink } from '@/components/ui/external-link'
import { MapPinIcon } from '@/components/ui/icons'
import { PageHeader } from '@/components/ui/page-header'
import { PageSection } from '@/components/ui/page-section'
import { StatusBadge } from '@/components/ui/status-badge'
import { type VirtualSection, VirtualSectionList } from '@/components/ui/virtual-section-list'
import { principles } from '@/data/about'
import { experience } from '@/data/experience'
import { pageMeta } from '@/data/pages'
import { profile } from '@/data/profile'
import { PortraitRipple } from '@/features/portrait-ripple'
import { pageHead } from '@/lib/seo'

export const Route = createFileRoute('/about')({
  head: () => pageHead(pageMeta.about.title, pageMeta.about.description, pageMeta.about.path),
  component: AboutPage,
})

const aboutSections: VirtualSection[] = [
  {
    id: 'about-experience',
    estimate: 720,
    content: (
      <PageSection label="Experience" ariaLabel="Work experience">
        <ExperienceList entries={experience} />
      </PageSection>
    ),
  },
  {
    id: 'about-stack',
    estimate: 510,
    content: (
      <PageSection label="Stack" ariaLabel="Technical stack">
        <div className="mt-8 grid gap-8 sm:grid-cols-2">
          {profile.stack.map((group) => (
            <div key={group.title}>
              <h2 className="font-mono text-[10px] uppercase tracking-[0.18em] text-accent">
                {group.title}
              </h2>
              <StackList items={group.items} className="mt-4" />
            </div>
          ))}
        </div>
      </PageSection>
    ),
  },
  {
    id: 'about-principles',
    estimate: 290,
    content: (
      <PageSection label="How I work" ariaLabel="Working principles">
        <div className="mt-8 grid gap-8 md:grid-cols-3">
          {principles.map((principle, index) => (
            <div key={principle.title} className="cursor-target border-l border-line pl-5">
              <span className="font-mono text-[9px] tracking-[0.18em] text-muted">
                {String(index + 1).padStart(2, '0')}
              </span>
              <h2 className="mt-4 text-lg font-medium text-ink">{principle.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-muted">{principle.body}</p>
            </div>
          ))}
        </div>
      </PageSection>
    ),
  },
  {
    id: 'about-resume',
    estimate: 90,
    content: (
      <div className="mt-20">
        <ExternalLink
          href={profile.resumeUrl}
          className="font-mono text-[9px] uppercase tracking-[0.14em] text-muted transition-colors hover:text-accent"
        >
          View resume
        </ExternalLink>
      </div>
    ),
  },
]

function AboutPage() {
  return (
    <div>
      <PageHeader
        eyebrow="03 / About"
        title="Build with intent."
        description="I care about the whole path: the interface someone touches, the API behind it, and the infrastructure that keeps it running."
      />

      <div className="mt-14 grid gap-12 border-t border-line pt-10 lg:grid-cols-[0.8fr_1.2fr]">
        <div>
          <PortraitRipple alt="Gopendranath Sasmal’s GitHub avatar" />
          <div className="cursor-target mt-5 w-fit">
            <p className="text-2xl font-medium tracking-[-0.03em] text-ink" translate="no">
              {profile.name}
            </p>
            <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.16em] text-muted">
              {profile.role}
            </p>
          </div>
          <div className="mt-6 space-y-3">
            <a
              href={profile.locationUrl}
              target="_blank"
              rel="noreferrer noopener"
              className="cursor-target flex w-fit items-center gap-2 font-mono text-[9px] uppercase leading-relaxed tracking-[0.14em] text-muted transition-colors hover:text-accent"
            >
              <MapPinIcon className="size-3.5 shrink-0" />
              {profile.location}
            </a>
            <StatusBadge iconClassName="size-3.5" label={profile.availability} />
          </div>
        </div>

        <div className="space-y-6 text-base leading-relaxed text-muted sm:text-lg">
          {profile.about.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </div>
      </div>

      <VirtualSectionList sections={aboutSections} />
    </div>
  )
}
