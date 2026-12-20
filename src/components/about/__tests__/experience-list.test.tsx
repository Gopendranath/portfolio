import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { ExperienceList } from '@/components/about/experience-list'
import { experience } from '@/data/experience'

it('renders each role, company, highlight, and stack', () => {
  render(<ExperienceList entries={experience} />)

  expect(screen.getByText('Founder & Full Stack Developer')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'GNSResume' })).toHaveAttribute(
    'href',
    'https://gnsresume.com',
  )
  expect(screen.getByText(/voice AI mock interview/)).toBeInTheDocument()
  expect(screen.getByText('Teaching Assistant')).toBeInTheDocument()
  expect(screen.getByText(/Mentored 50\+ students/)).toBeInTheDocument()
  expect(screen.getAllByText(/Neon Postgres/).length).toBeGreaterThan(0)
})
