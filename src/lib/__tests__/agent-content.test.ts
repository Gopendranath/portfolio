import { describe, expect, it } from 'vitest'
import {
  type AgentContentInput,
  createAgentData,
  createJsonLd,
  renderAgentData,
  renderLlmsFullTxt,
  renderLlmsTxt,
  renderSitemapXml,
} from '@/lib/agent-content'

const input: AgentContentInput = {
  origin: 'https://example.com/',
  siteTitle: 'Test Portfolio',
  siteDescription: 'A test portfolio for agent discovery.',
  imageUrl: 'https://example.com/avatar.png',
  profile: {
    name: 'Test Person',
    firstName: 'Test',
    lastName: 'Person',
    role: 'Full Stack Developer',
    location: 'BTM Layout, Bengaluru, India',
    locationUrl: 'https://maps.example.com',
    timezone: 'IST (UTC+5:30)',
    email: 'test@example.com',
    availability: 'Open to work',
    bio: 'Builds web products.',
    about: ['First paragraph.', 'Second paragraph.'],
    socials: [
      { id: 'github', label: 'GitHub', href: 'https://github.com/test' },
      { id: 'linkedin', label: 'LinkedIn', href: 'https://linkedin.com/in/test' },
      { id: 'x', label: 'X', href: 'https://x.com/test' },
      { id: 'coffee', label: 'Buy Me a Coffee', href: 'https://buymeacoffee.com/test' },
      { id: 'email', label: 'test@example.com', href: 'mailto:test@example.com' },
    ],
    stack: [
      { title: 'Frontend', items: ['React', 'TypeScript'] },
      { title: 'Backend', items: ['Node.js'] },
    ],
    resumeAvailable: false,
  },
  projects: [
    {
      slug: 'alpha',
      title: 'Alpha',
      year: '2026',
      summary: 'Alpha summary.',
      stack: ['React', 'TypeScript'],
      links: [
        { label: 'Live', href: 'https://alpha.example.com' },
        { label: 'Code', href: 'https://github.com/test/alpha' },
      ],
      featured: true,
    },
    {
      slug: 'beta',
      title: 'Beta',
      year: '2025',
      summary: 'Beta summary.',
      stack: ['Node.js'],
      links: [{ label: 'Code', href: 'https://github.com/test/beta' }],
    },
  ],
  principles: [{ title: 'Ship end to end', body: 'Own the whole path.' }],
  pages: [
    { path: '/', title: 'Home', description: 'Home description.' },
    { path: '/projects', title: 'Projects', description: 'Projects description.' },
  ],
}

describe('renderLlmsTxt', () => {
  it('writes a concise, linked agent map with current facts', () => {
    const output = renderLlmsTxt(input)

    expect(output).toContain('# Test Portfolio')
    expect(output).toContain('> A test portfolio for agent discovery.')
    expect(output).toContain('Base URL: https://example.com/')
    expect(output).toContain('Contact: test@example.com')
    expect(output).toContain('- [Home](/) : Home description.')
    expect(output).toContain('- [Projects](/projects) : Projects description.')
    expect(output).toContain('- [Alpha](https://alpha.example.com)')
    expect(output).toContain('- [Beta](https://github.com/test/beta)')
    expect(output).toContain('[Full text](/llms-full.txt)')
    expect(output).toContain('[Structured data](/agent-data.json)')
    expect(output).toContain('[Agent catalog](/agent-catalog.json)')
    expect(output).toContain('[ARD manifest](/.well-known/ard.json)')
    expect(output).not.toContain('No chat backend')
  })
})

describe('renderLlmsFullTxt', () => {
  it('includes complete prose, stack, projects, and contact details', () => {
    const output = renderLlmsFullTxt(input)

    expect(output).toContain('First paragraph.')
    expect(output).toContain('Second paragraph.')
    expect(output).toContain('Ship end to end')
    expect(output).toContain('Own the whole path.')
    expect(output).toContain('Alpha summary.')
    expect(output).toContain('Beta summary.')
    expect(output).toContain('### Frontend')
    expect(output).toContain('- Node.js')
    expect(output).toContain('Open to work')
    expect(output).toContain('test@example.com')
  })
})

describe('renderAgentData', () => {
  it('writes parseable structured data with absolute resource URLs', () => {
    const data = createAgentData(input)

    expect(data.profile.name).toBe('Test Person')
    expect(data.projects).toHaveLength(2)
    expect(data.pages).toHaveLength(2)
    expect(data.resources.llms).toBe('https://example.com/llms.txt')
    expect(data.resources.agentData).toBe('https://example.com/agent-data.json')

    const parsed = JSON.parse(renderAgentData(input)) as typeof data
    expect(parsed.site.url).toBe('https://example.com/')
    expect(parsed.projects[0]?.links[0]?.href).toBe('https://alpha.example.com')
  })
})

describe('renderSitemapXml', () => {
  it('writes XML for every page instead of the SPA shell', () => {
    const output = renderSitemapXml(input)

    expect(output.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true)
    expect(output).toContain('<loc>https://example.com/</loc>')
    expect(output).toContain('<loc>https://example.com/projects</loc>')
    expect(output).not.toContain('<!doctype html>')
  })
})

describe('createJsonLd', () => {
  it('describes the person, profile page, and projects', () => {
    const parsed = JSON.parse(createJsonLd(input)) as {
      '@graph': Array<{ '@type': string; sameAs?: string[]; itemListElement?: unknown[] }>
    }
    const types = parsed['@graph'].map((node) => node['@type'])
    const person = parsed['@graph'].find((node) => node['@type'] === 'Person')
    const projects = parsed['@graph'].find((node) => node['@type'] === 'ItemList')

    expect(types).toEqual(['Person', 'ProfilePage', 'ItemList'])
    expect(person?.sameAs).toEqual([
      'https://github.com/test',
      'https://linkedin.com/in/test',
      'https://x.com/test',
    ])
    expect(projects?.itemListElement).toHaveLength(2)
  })
})
