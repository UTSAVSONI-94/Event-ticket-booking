import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test } from 'vitest'
import {
  adapter,
  regularUser,
  reply,
  testToken,
  tokenKey,
  visit,
} from '../test-api'

const password = 'correct horse battery staple'

async function fillRegistration(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('Name', { exact: true }), 'Ada')
  await user.type(screen.getByLabelText('Email address'), 'ada@example.com')
  await user.type(screen.getByLabelText('Password', { exact: true }), password)
  await user.type(screen.getByLabelText('Confirm password'), password)
}

async function fillLogin(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('Email address'), 'ada@example.com')
  await user.type(screen.getByLabelText('Password', { exact: true }), password)
}

test('registers against the API, keeps confirmation local, and redirects to login', async () => {
  adapter.mockImplementation(async (config) => {
    expect(config.url).toBe('/api/auth/register')
    expect(JSON.parse(config.data)).toEqual({
      name: 'Ada',
      email: 'ada@example.com',
      password,
    })
    return reply(config, regularUser, 201)
  })
  visit('/register')
  const user = userEvent.setup()
  await fillRegistration(user)
  await user.click(screen.getByRole('button', { name: 'Create an account' }))
  expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeVisible()
  expect(screen.getByRole('status')).toHaveTextContent('Account created.')
  expect(sessionStorage.length).toBe(0)
})

test('registration provides field-level validation for missing and mismatched values', async () => {
  visit('/register')
  const user = userEvent.setup()
  await user.type(screen.getByLabelText('Email address'), 'invalid')
  await user.type(screen.getByLabelText('Password', { exact: true }), 'short')
  await user.type(screen.getByLabelText('Confirm password'), 'different')
  await user.click(screen.getByRole('button', { name: 'Create an account' }))
  expect(
    screen.getByLabelText('Name', { exact: true }),
  ).toHaveAccessibleDescription('Enter your name.')
  expect(screen.getByLabelText('Email address')).toHaveAccessibleDescription(
    'Enter a valid email address.',
  )
  expect(screen.getByLabelText('Password', { exact: true })).toHaveAttribute(
    'aria-invalid',
    'true',
  )
  expect(screen.getByLabelText('Confirm password')).toHaveAccessibleDescription(
    'Passwords do not match.',
  )
  expect(adapter).not.toHaveBeenCalled()
})

test('registration shows the server duplicate error on the email field', async () => {
  adapter.mockImplementation(async (config) =>
    reply(config, { detail: 'Email is already registered.' }, 409),
  )
  visit('/register')
  const user = userEvent.setup()
  await fillRegistration(user)
  await user.click(screen.getByRole('button', { name: 'Create an account' }))
  expect(await screen.findByText('Email is already registered.')).toBeVisible()
  expect(screen.getByLabelText('Email address')).toHaveAccessibleDescription(
    'Email is already registered.',
  )
})

test('logs in against the API and stores only the JWT', async () => {
  const token = testToken()
  adapter.mockImplementation(async (config) => {
    expect(config.url).toBe('/api/auth/login')
    expect(config.headers.has('Authorization')).toBe(false)
    expect(JSON.parse(config.data)).toEqual({
      email: 'ada@example.com',
      password,
    })
    return reply(config, {
      access_token: token,
      token_type: 'bearer',
      user: regularUser,
    })
  })
  visit('/login')
  const user = userEvent.setup()
  await fillLogin(user)
  await user.click(screen.getByRole('button', { name: 'Sign in' }))
  expect(
    await screen.findByRole('heading', { name: 'Find your next event' }),
  ).toBeVisible()
  expect(sessionStorage.getItem(tokenKey)).toBe(token)
  expect(sessionStorage.length).toBe(1)
})

test('login sends no request for missing credentials and shows invalid credentials inline', async () => {
  adapter.mockImplementation(async (config) =>
    reply(config, { detail: 'Invalid email or password.' }, 401),
  )
  visit('/login')
  const user = userEvent.setup()
  const submit = screen.getByRole('button', { name: 'Sign in' })
  await user.click(submit)
  expect(
    screen.getByLabelText('Password', { exact: true }),
  ).toHaveAccessibleDescription('Enter your password.')
  expect(adapter).not.toHaveBeenCalled()
  await fillLogin(user)
  await user.click(submit)
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Invalid email or password.',
  )
  expect(screen.getByRole('heading', { name: 'Sign in' })).toBeVisible()
  expect(sessionStorage.length).toBe(0)
})

test.each(['/login', '/register'])(
  '%s prevents duplicate submissions while pending',
  async (path) => {
    let finish!: () => void
    adapter.mockImplementation(
      (config) =>
        new Promise((resolve) => {
          finish = () =>
            resolve(
              reply(
                config,
                path === '/register'
                  ? regularUser
                  : {
                      access_token: testToken(),
                      token_type: 'bearer',
                      user: regularUser,
                    },
              ),
            )
        }),
    )
    visit(path)
    const user = userEvent.setup()
    if (path === '/register') await fillRegistration(user)
    else await fillLogin(user)
    const submit = screen.getByRole('button', {
      name: path === '/register' ? 'Create an account' : 'Sign in',
    })
    await user.click(submit)
    expect(submit).toBeDisabled()
    expect(submit).toHaveAttribute('aria-busy', 'true')
    await user.click(submit)
    expect(adapter).toHaveBeenCalledTimes(1)
    finish()
    await screen.findByRole('heading', {
      name: path === '/register' ? 'Sign in' : 'Find your next event',
    })
  },
)
