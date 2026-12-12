import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { expect, test } from 'vitest'
import { App } from './App'

test.each([
  ['/', 'Find your next event'],
  ['/login', 'Sign in'],
  ['/register', 'Create an account'],
  ['/my-bookings', 'My bookings'],
  ['/admin', 'Manage events'],
])('renders the %s route in the main layout', (path, title) => {
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
  expect(screen.getByRole('main')).toContainElement(
    screen.getByRole('heading', { name: title, level: 1 }),
  )
  expect(
    screen.getByRole('navigation', { name: 'Main navigation' }),
  ).toBeVisible()
  expect(screen.getByRole('link', { name: 'Skip to content' })).toHaveAttribute(
    'href',
    '#main-content',
  )
})

test('navigation updates the current page and content', async () => {
  render(
    <MemoryRouter>
      <App />
    </MemoryRouter>,
  )
  const discover = screen.getByRole('link', { name: 'Discover' })
  expect(discover).toHaveAttribute('aria-current', 'page')
  const bookings = screen.getByRole('link', { name: 'My bookings' })
  await userEvent.setup().click(bookings)
  expect(bookings).toHaveAttribute('aria-current', 'page')
  expect(
    screen.getByRole('heading', { name: 'My bookings', level: 1 }),
  ).toBeVisible()
})
