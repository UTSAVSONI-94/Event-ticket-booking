import { env } from 'node:process'
import {
  expect,
  type APIRequestContext,
  type Locator,
  type Page,
} from '@playwright/test'

function required(name: string) {
  const value = env[name]
  if (!value) throw new Error(`Missing integration fixture: ${name}`)
  return value
}

export const booker = 'booker@example.com'
export const admin = 'admin@example.com'
export const password = required('E2E_PASSWORD')
export const eventDate = required('E2E_EVENT_DATE')
export const api = required('E2E_API_URL')
export const ids = {
  jazz: required('E2E_JAZZ_ID'),
  past: required('E2E_PAST_ID'),
  sold: required('E2E_SOLD_ID'),
  otherBooking: required('E2E_OTHER_BOOKING_ID'),
}

export async function signIn(page: Page, email: string) {
  await page.goto('/login')
  await page.getByLabel('Email address').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(
    page.getByRole('heading', { name: 'Find your next event' }),
  ).toBeVisible()
}

export async function authenticate(request: APIRequestContext, email = booker) {
  const response = await request.post(`${api}/api/auth/login`, {
    data: { email, password },
  })
  expect(response.status()).toBe(200)
  const { access_token } = (await response.json()) as { access_token: string }
  return { Authorization: `Bearer ${access_token}` }
}

export async function fillEvent(dialog: Locator, code: string, name: string) {
  await dialog.getByLabel('Event code', { exact: true }).fill(code)
  await dialog.getByLabel('Event name', { exact: true }).fill(name)
  await dialog.getByLabel('Venue', { exact: true }).fill('Studio Hall')
  await dialog.getByLabel('Category', { exact: true }).fill('Theatre')
  await dialog.getByLabel('Event date and time').fill(`${eventDate}T20:30`)
  await dialog.getByLabel('Ticket price').fill('35.50')
  await dialog.getByLabel('Available seats').fill('20')
}
