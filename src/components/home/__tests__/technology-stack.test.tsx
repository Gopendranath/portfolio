import { render, screen, within } from '@testing-library/react'
import { expect, it } from 'vitest'
import { TechnologyStack } from '@/components/home/technology-stack'

it('renders the core technology list', () => {
  render(<TechnologyStack />)

  expect(screen.getByRole('region', { name: 'Technology stack' })).toBeInTheDocument()

  const list = screen.getByRole('list')
  expect(within(list).getAllByRole('listitem')).toHaveLength(12)
  expect(within(list).getByText('React')).toBeInTheDocument()
})
