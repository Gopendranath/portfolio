import { describe, expect, it } from 'vitest'
import { profile } from '@/data/profile'
import {
  createCheckAvailabilityTool,
  createGetContactTool,
  createGetProfileTool,
} from '@/lib/webmcp/profile-tools'

const options = { signal: new AbortController().signal }

describe('get-profile', () => {
  it('returns the profile with non-email socials', () => {
    const result = createGetProfileTool(profile).execute({}, options)

    expect(result.name).toBe('Gopendranath Sasmal')
    expect(result.firstName).toBe('Gopendranath')
    expect(result.lastName).toBe('Sasmal')
    expect(result.role).toBe('Full Stack Developer')
    expect(result.location).toBe('BTM Layout, Bengaluru, India')
    expect(result.locationUrl).toBe(profile.locationUrl)
    expect(result.timezone).toBe('IST (UTC+5:30)')
    expect(result.bio).toBe(profile.bio)
    expect(result.about).toEqual(profile.about)
    expect(result.stack).toEqual(profile.stack.map(({ title, items }) => ({ title, items })))
    expect(result.socials).toEqual([
      { label: 'GitHub', href: 'https://github.com/Gopendranath' },
      { label: 'LinkedIn', href: 'https://linkedin.com/in/gns99' },
      { label: 'X', href: 'https://x.com/AssassinsEmper1' },
      { label: 'Buy Me a Coffee', href: 'https://buymeacoffee.com/gopendranath' },
    ])
  })

  it('ignores missing input', () => {
    const result = createGetProfileTool(profile).execute(undefined, options)

    expect(result.name).toBe('Gopendranath Sasmal')
    expect(result.socials).toHaveLength(4)
  })
})

describe('check-availability', () => {
  it('reports availability, location, and resume status', () => {
    expect(createCheckAvailabilityTool(profile).execute({}, options)).toEqual({
      availability: 'Open to work',
      openToWork: true,
      location: 'BTM Layout, Bengaluru, India',
      locationUrl:
        'https://www.google.com/maps/search/?api=1&query=BTM%20Layout%2C%20Bengaluru%2C%20Karnataka%2C%20India',
      timezone: 'IST (UTC+5:30)',
      resumeAvailable: true,
      resumeUrl: profile.resumeUrl,
      note: '',
    })
  })

  it('reports availability when input is missing', () => {
    expect(createCheckAvailabilityTool(profile).execute(undefined, options)).toEqual({
      availability: 'Open to work',
      openToWork: true,
      location: 'BTM Layout, Bengaluru, India',
      locationUrl:
        'https://www.google.com/maps/search/?api=1&query=BTM%20Layout%2C%20Bengaluru%2C%20Karnataka%2C%20India',
      timezone: 'IST (UTC+5:30)',
      resumeAvailable: true,
      resumeUrl: profile.resumeUrl,
      note: '',
    })
  })
})

describe('get-contact', () => {
  it('returns email and non-email socials', () => {
    const result = createGetContactTool(profile).execute({}, options)

    expect(result.email).toBe('gopendranathsasmal7@gmail.com')
    expect(result.mailto).toBe('mailto:gopendranathsasmal7@gmail.com')
    expect(result.preferredChannel).toBe('email')
    expect(result.location).toBe(profile.location)
    expect(result.locationUrl).toBe(profile.locationUrl)
    expect(result.timezone).toBe(profile.timezone)
    expect(result.socials.map(({ label }) => label)).toEqual([
      'GitHub',
      'LinkedIn',
      'X',
      'Buy Me a Coffee',
    ])
  })

  it('returns contact details when input is missing', () => {
    expect(createGetContactTool(profile).execute(undefined, options).email).toBe(
      'gopendranathsasmal7@gmail.com',
    )
  })
})
