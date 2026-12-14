import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test } from 'vitest'
import { apiClient } from './api/client'
import {
  adapter,
  adminUser,
  bookingsAdapter,
  regularUser,
  reply,
  testToken,
  tokenKey,
  visit,
} from './test-api'

test.each(['/login', '/register'])(
  'renders guest route %s in the main layout',
  (path) => {
    visit(path)
    const title = path === '/login' ? 'Sign in' : 'Create an account'
    expect(screen.getByRole('main')).toContainElement(
      screen.getByRole('heading', { name: title, level: 1 }),
    )
    expect(
      screen.getByRole('navigation', { name: 'Main navigation' }),
    ).toBeVisible()
    expect(
      screen.getByRole('link', { name: 'Skip to content' }),
    ).toHaveAttribute('href', '#main-content')
  },
)

test.each(['/', '/my-bookings', '/admin'])(
  'protects %s for guests',
  async (path) => {
    visit(path)
    expect(
      await screen.findByRole('heading', { name: 'Sign in', level: 1 }),
    ).toBeVisible()
    expect(adapter).not.toHaveBeenCalled()
  },
)

test('restores the session on refresh and allows navigation to booking history', async () => {
  const token = testToken()
  sessionStorage.setItem(tokenKey, token)
  adapter.mockImplementation(async (config) => {
    expect(config.url).toBe('/api/auth/me')
    expect(config.headers.get('Authorization')).toBe(`Bearer ${token}`)
    return reply(config, regularUser)
  })

  visit('/')
  expect(
    await screen.findByRole('heading', {
      name: 'Find your next event',
      level: 1,
    }),
  ).toBeVisible()
  expect(screen.getByRole('link', { name: 'Discover' })).toHaveAttribute(
    'aria-current',
    'page',
  )
  const bookings = screen.getByRole('link', { name: 'My bookings' })
  await userEvent.setup().click(bookings)
  expect(bookings).toHaveAttribute('aria-current', 'page')
  expect(
    screen.getByRole('heading', { name: 'My bookings', level: 1 }),
  ).toBeVisible()
  expect(sessionStorage.length).toBe(1)
})

test('regular users are redirected from admin and do not see the admin link', async () => {
  sessionStorage.setItem(tokenKey, testToken())
  adapter.mockImplementation(async (config) => reply(config, regularUser))
  visit('/admin')
  expect(
    await screen.findByRole('heading', { name: 'Find your next event' }),
  ).toBeVisible()
  expect(screen.queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument()
})

test('admins can navigate to the admin area and can log out', async () => {
  sessionStorage.setItem(tokenKey, testToken())
  adapter.mockImplementation(async (config) => reply(config, adminUser))
  visit('/')
  const user = userEvent.setup()
  await user.click(await screen.findByRole('link', { name: 'Admin' }))
  expect(screen.getByRole('heading', { name: 'Manage events' })).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Sign out' }))
  expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeVisible()
  expect(sessionStorage.getItem(tokenKey)).toBeNull()
  expect(screen.queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument()
})

test('an unauthorized restoration clears the token and does not retry in a loop', async () => {
  sessionStorage.setItem(tokenKey, testToken())
  adapter.mockImplementation(async (config) =>
    reply(config, { detail: 'Invalid authentication' }, 401),
  )
  visit('/my-bookings')
  expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeVisible()
  expect(sessionStorage.getItem(tokenKey)).toBeNull()
  expect(adapter).toHaveBeenCalledTimes(1)
})

test('an unauthorized protected request after restoration ends the session', async () => {
  const token = testToken()
  sessionStorage.setItem(tokenKey, token)
  adapter.mockImplementationOnce(async (config) => reply(config, regularUser))
  visit('/my-bookings')
  await screen.findByRole('heading', { name: 'My bookings' })
  bookingsAdapter.mockImplementationOnce(async (config) => {
    expect(config.headers.get('Authorization')).toBe(`Bearer ${token}`)
    return reply(config, { detail: 'Invalid authentication' }, 401)
  })
  await expect(apiClient.get('/api/bookings/me')).rejects.toMatchObject({
    response: { status: 401 },
  })
  expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeVisible()
  expect(sessionStorage.getItem(tokenKey)).toBeNull()
})

test('an already expired token is cleared without entering a protected route', async () => {
  sessionStorage.setItem(tokenKey, testToken(-10))
  visit('/')
  expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeVisible()
  expect(sessionStorage.getItem(tokenKey)).toBeNull()
  expect(adapter).not.toHaveBeenCalled()
})

test('restoration can retry a network failure without discarding a valid token', async () => {
  const token = testToken()
  sessionStorage.setItem(tokenKey, token)
  adapter.mockImplementationOnce(async (config) =>
    reply(config, { detail: 'Temporary unavailable' }, 503),
  )
  adapter.mockImplementationOnce(async (config) => reply(config, regularUser))
  visit('/')
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Could not verify your session.',
  )
  expect(sessionStorage.getItem(tokenKey)).toBe(token)
  await userEvent
    .setup()
    .click(screen.getByRole('button', { name: 'Try again' }))
  await waitFor(() =>
    expect(
      screen.getByRole('heading', { name: 'Find your next event' }),
    ).toBeVisible(),
  )
})
