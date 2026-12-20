import type { ExperienceEntry } from './types.ts'

export const experience: readonly ExperienceEntry[] = [
  {
    role: 'Founder & Full Stack Developer',
    company: 'GNSResume',
    companyUrl: 'https://gnsresume.com',
    location: 'Bengaluru, India',
    period: 'Feb 2026 - Present',
    highlights: [
      'Shipped an ATS-focused resume builder with structured editing, a live paginated preview, two layouts, and read-only share links.',
      'Implemented ATS scoring, job-description matching, and a PDF text-layer verifier with extracted text, parse checks, explainable failures, and keyword gaps.',
      'Built the Next.js 16 / React 19 / TypeScript product on Neon Postgres with Drizzle ORM, Clerk authentication, and Razorpay billing.',
      'Launched a live voice AI mock interview and a recruiter-style text grill, each producing a structured practice report and a Make-from-text draft.',
      'Released a free in-browser ATS checker that scans locally without uploading files, alongside a free PDF export tier.',
      'Building an AI enhancement layer for resume tailoring, keyword suggestions, and content refinement.',
    ],
    stack: [
      'Next.js',
      'React',
      'TypeScript',
      'Neon Postgres',
      'Drizzle ORM',
      'Clerk',
      'Razorpay',
      'AI',
    ],
  },
  {
    role: 'Teaching Assistant',
    company: 'AlmaBetter',
    companyUrl: 'https://www.almabetter.com',
    location: 'Bengaluru, India',
    period: 'Sep 2024 - Nov 2025',
    highlights: [
      'Mentored 50+ students in web development and reviewed their code, raising project completion rates by 25%.',
      'Engineered a high-performance e-commerce REST API with Node.js, Express, and MongoDB.',
      'Automated CI/CD pipelines to AWS EC2.',
    ],
    stack: ['Node.js', 'Express', 'MongoDB', 'AWS EC2', 'CI/CD'],
  },
]
