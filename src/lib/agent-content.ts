export interface AgentSocialLink {
  id: string
  label: string
  href: string
}

export interface AgentStackGroup {
  title: string
  items: readonly string[]
}

export interface AgentProfile {
  name: string
  firstName: string
  lastName: string
  role: string
  location: string
  locationUrl: string
  timezone: string
  email: string
  availability: string
  bio: string
  about: readonly string[]
  socials: readonly AgentSocialLink[]
  stack: readonly AgentStackGroup[]
  resumeAvailable: boolean
}

export interface AgentProjectLink {
  label: string
  href: string
}

export interface AgentProject {
  slug: string
  title: string
  year: string
  summary: string
  stack: readonly string[]
  links: readonly AgentProjectLink[]
  featured?: boolean
}

export interface AgentPrinciple {
  title: string
  body: string
}

export interface AgentPage {
  path: string
  title: string
  description: string
}

export interface AgentDataPage extends AgentPage {
  url: string
}

export interface AgentResources {
  llms: string
  llmsFull: string
  agentData: string
  catalog: string
  ard: string
  sitemap: string
}

export interface AgentDataProfile {
  name: string
  firstName: string
  lastName: string
  role: string
  location: string
  locationUrl: string
  timezone: string
  email: string
  availability: string
  bio: string
  about: readonly string[]
  socials: readonly AgentSocialLink[]
  resumeAvailable: boolean
}

export interface AgentData {
  site: {
    name: string
    url: string
    description: string
  }
  profile: AgentDataProfile
  stack: readonly AgentStackGroup[]
  principles: readonly AgentPrinciple[]
  projects: readonly AgentProject[]
  pages: readonly AgentDataPage[]
  resources: AgentResources
}

export interface AgentContentInput {
  origin: string
  siteTitle: string
  siteDescription: string
  imageUrl: string
  profile: AgentProfile
  projects: readonly AgentProject[]
  principles: readonly AgentPrinciple[]
  pages: readonly AgentPage[]
}

function siteBase(origin: string): string {
  return origin.replace(/\/+$/, '')
}

function absoluteUrl(origin: string, path: string): string {
  if (/^https?:\/\//i.test(path)) {
    return path
  }

  const base = siteBase(origin)
  return `${base}${path.startsWith('/') ? path : `/${path}`}`
}

function pageUrl(origin: string, path: string): string {
  return path === '/' ? `${siteBase(origin)}/` : absoluteUrl(origin, path)
}

function unique(values: readonly string[]): string[] {
  return [...new Set(values)]
}

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')
}

function createResources(origin: string): AgentResources {
  const base = siteBase(origin)

  return {
    llms: `${base}/llms.txt`,
    llmsFull: `${base}/llms-full.txt`,
    agentData: `${base}/agent-data.json`,
    catalog: `${base}/agent-catalog.json`,
    ard: `${base}/.well-known/ard.json`,
    sitemap: `${base}/sitemap.xml`,
  }
}

export function createAgentData(input: AgentContentInput): AgentData {
  const { profile } = input

  return {
    site: {
      name: input.siteTitle,
      url: pageUrl(input.origin, '/'),
      description: input.siteDescription,
    },
    profile: {
      name: profile.name,
      firstName: profile.firstName,
      lastName: profile.lastName,
      role: profile.role,
      location: profile.location,
      locationUrl: profile.locationUrl,
      timezone: profile.timezone,
      email: profile.email,
      availability: profile.availability,
      bio: profile.bio,
      about: [...profile.about],
      socials: profile.socials.map((social) => ({ ...social })),
      resumeAvailable: profile.resumeAvailable,
    },
    stack: profile.stack.map((group) => ({
      title: group.title,
      items: [...group.items],
    })),
    principles: input.principles.map((principle) => ({ ...principle })),
    projects: input.projects.map((project) => ({
      slug: project.slug,
      title: project.title,
      year: project.year,
      summary: project.summary,
      stack: [...project.stack],
      links: project.links.map((link) => ({ ...link })),
      ...(project.featured === undefined ? {} : { featured: project.featured }),
    })),
    pages: input.pages.map((page) => ({
      ...page,
      url: pageUrl(input.origin, page.path),
    })),
    resources: createResources(input.origin),
  }
}

export function renderAgentData(input: AgentContentInput): string {
  return `${JSON.stringify(createAgentData(input), null, 2)}\n`
}

export function renderLlmsTxt(input: AgentContentInput): string {
  const data = createAgentData(input)
  const { profile } = data
  const lines = [
    `# ${input.siteTitle}`,
    '',
    `> ${input.siteDescription}`,
    '',
    `Base URL: ${siteBase(input.origin)}/`,
    '',
    `Contact: ${profile.email}`,
    `Location: ${profile.location} (${profile.timezone})`,
    `Availability: ${profile.availability}${
      profile.resumeAvailable ? '' : '. Resume is not currently published.'
    }`,
    '',
    `Stack: ${data.stack.map((group) => `${group.title}: ${group.items.join(', ')}`).join('; ')}.`,
    '',
    'This is a client-rendered React portfolio. The files below are generated from the same source data as the pages at build time. A plain HTTP fetch is enough; JavaScript is not required.',
    '',
    '## Pages',
    '',
    ...data.pages.map((page) => `- [${page.title}](${page.path}) : ${page.description}`),
    '',
    '## Projects',
    '',
    ...data.projects.map((project) => {
      const primary = project.links[0]?.href ?? data.resources.catalog
      const links = project.links.map((link) => `[${link.label}](${link.href})`).join(', ')

      return `- [${project.title}](${primary}) : ${project.summary} Stack: ${project.stack.join(', ')}. Links: ${links}.`
    }),
    '',
    '## Profiles',
    '',
    ...profile.socials.map(
      (social) =>
        `- [${social.label}](${social.href}) : ${
          social.id === 'email'
            ? 'Preferred contact channel'
            : social.id === 'coffee'
              ? 'Support link'
              : 'Profile'
        }`,
    ),
    '',
    '## Agent resources',
    '',
    '- [Full text](/llms-full.txt) : Complete profile, bio, principles, projects, stack, and contact details.',
    '- [Structured data](/agent-data.json) : The same facts as JSON.',
    '- [Agent catalog](/agent-catalog.json) : Public pages and read-only WebMCP tool descriptions.',
    '- [ARD manifest](/.well-known/ard.json) : Agentic Resource Discovery manifest.',
    '- [Sitemap](/sitemap.xml) : Every public page.',
    '',
  ]

  return `${lines.join('\n')}\n`
}

export function renderLlmsFullTxt(input: AgentContentInput): string {
  const data = createAgentData(input)
  const { profile } = data
  const lines = [
    `# ${input.siteTitle}`,
    '',
    `> ${input.siteDescription}`,
    '',
    `Base URL: ${siteBase(input.origin)}/`,
    '',
    'This file is generated from the portfolio source data at build time. It mirrors the public pages for agents that cannot execute JavaScript.',
    '',
    '## Profile',
    '',
    `- Name: ${profile.name}`,
    `- Role: ${profile.role}`,
    `- Location: ${profile.location}`,
    `- Location URL: ${profile.locationUrl}`,
    `- Timezone: ${profile.timezone}`,
    `- Email: ${profile.email}`,
    `- Availability: ${profile.availability}`,
    `- Resume: ${profile.resumeAvailable ? 'Available' : 'Not published'}`,
    '',
    '## About',
    '',
    ...profile.about.flatMap((paragraph) => [paragraph, '']),
    '## Principles',
    '',
    ...data.principles.flatMap((principle) => [`### ${principle.title}`, '', principle.body, '']),
    '## Stack',
    '',
    ...data.stack.flatMap((group) => [
      `### ${group.title}`,
      '',
      ...group.items.map((item) => `- ${item}`),
      '',
    ]),
    '## Projects',
    '',
    ...data.projects.flatMap((project) => [
      `### ${project.title} (${project.year})`,
      '',
      project.summary,
      '',
      `- Stack: ${project.stack.join(', ')}`,
      `- Links: ${project.links.map((link) => `[${link.label}](${link.href})`).join(', ')}`,
      '',
    ]),
    '## Pages',
    '',
    ...data.pages.flatMap((page) => [
      `### ${page.title}`,
      '',
      `- URL: ${page.url}`,
      `- Description: ${page.description}`,
      '',
    ]),
    '## Contact',
    '',
    `- Email: ${profile.email}`,
    `- Location: ${profile.location}`,
    `- Location URL: ${profile.locationUrl}`,
    `- Timezone: ${profile.timezone}`,
    '',
    '## Profiles',
    '',
    ...profile.socials.map((social) => `- [${social.label}](${social.href})`),
    '',
    '## Agent resources',
    '',
    `- [Concise map](${data.resources.llms})`,
    `- [Structured data](${data.resources.agentData})`,
    `- [Agent catalog](${data.resources.catalog})`,
    `- [ARD manifest](${data.resources.ard})`,
    `- [Sitemap](${data.resources.sitemap})`,
    '',
  ]

  return `${lines.join('\n')}\n`
}

export function renderSitemapXml(input: AgentContentInput): string {
  const data = createAgentData(input)
  const urls = data.pages
    .map((page) => `  <url>\n    <loc>${escapeXml(page.url)}</loc>\n  </url>`)
    .join('\n')

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    urls,
    '</urlset>',
    '',
  ].join('\n')
}

export function createJsonLd(input: AgentContentInput): string {
  const data = createAgentData(input)
  const base = siteBase(input.origin)
  const sameAs = data.profile.socials
    .filter((social) => social.id !== 'email' && social.id !== 'coffee')
    .map((social) => social.href)
  const knowsAbout = unique(data.stack.flatMap((group) => [...group.items]))

  const graph = [
    {
      '@type': 'Person',
      '@id': `${base}/#person`,
      name: data.profile.name,
      url: data.site.url,
      image: input.imageUrl,
      jobTitle: data.profile.role,
      email: `mailto:${data.profile.email}`,
      description: data.profile.bio,
      homeLocation: {
        '@type': 'Place',
        name: data.profile.location,
      },
      sameAs,
      knowsAbout,
    },
    {
      '@type': 'ProfilePage',
      '@id': `${base}/#profile-page`,
      url: data.site.url,
      name: input.siteTitle,
      description: input.siteDescription,
      mainEntity: { '@id': `${base}/#person` },
    },
    {
      '@type': 'ItemList',
      '@id': `${base}/#projects`,
      name: 'Selected projects',
      itemListElement: data.projects.map((project, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        item: {
          '@type': 'CreativeWork',
          '@id': `${base}/projects#${project.slug}`,
          name: project.title,
          description: project.summary,
          url: project.links[0]?.href ?? `${base}/projects`,
          sameAs: project.links.map((link) => link.href),
          keywords: project.stack.join(', '),
          creator: { '@id': `${base}/#person` },
        },
      })),
    },
  ]

  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }, null, 2).replaceAll(
    '<',
    '\\u003c',
  )
}
