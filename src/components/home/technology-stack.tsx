import { TechnologyIcon, type TechnologyIconName } from '@/components/ui/technology-icon'

interface Technology {
  name: string
  icon: TechnologyIconName
}

const technologies: readonly Technology[] = [
  { name: 'React', icon: 'react' },
  { name: 'TypeScript', icon: 'typescript' },
  { name: 'Next.js', icon: 'nextjs' },
  { name: 'Node.js', icon: 'nodejs' },
  { name: 'Java', icon: 'java' },
  { name: 'Spring Boot', icon: 'springboot' },
  { name: 'Spring AI', icon: 'spring' },
  { name: 'Tailwind CSS', icon: 'tailwind' },
  { name: 'PostgreSQL', icon: 'postgresql' },
  { name: 'Redis', icon: 'redis' },
  { name: 'LangChain', icon: 'langchain' },
  { name: 'Docker', icon: 'docker' },
]

interface TechnologyStackProps {
  className?: string
}

export function TechnologyStack({ className }: TechnologyStackProps) {
  return (
    <section aria-label="Technology stack" className={className}>
      <ul className="flex flex-wrap items-center gap-x-10 gap-y-4">
        {technologies.map((technology) => (
          <li
            key={technology.name}
            translate="no"
            className="flex items-center gap-2.5 text-muted transition-colors hover:text-ink"
          >
            <TechnologyIcon name={technology.icon} className="size-5 shrink-0" />
            <span className="font-mono text-[11px] tracking-[0.02em]">{technology.name}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
