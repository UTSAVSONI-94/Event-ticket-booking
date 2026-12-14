import { expect, test } from '@playwright/test'
import { booker, signIn } from './support'

test('the event and cancelled booking are still visible from a new browser session', async ({
  page,
}) => {
  await signIn(page, booker)
  const kept = page.getByRole('article', {
    name: 'Updated Persistence Showcase',
  })
  await expect(kept.getByText('Grand Studio', { exact: true })).toBeVisible()
  await expect(
    kept.getByText('25 seats available', { exact: true }),
  ).toBeVisible()
  const jazz = page.getByRole('article', { name: 'Harbour Jazz' })
  await expect(
    jazz.getByText('5 seats available', { exact: true }),
  ).toBeVisible()

  await page.getByRole('link', { name: 'My bookings' }).click()
  const booking = page.getByRole('article', { name: 'Harbour Jazz' })
  await expect(booking.getByText('Cancelled', { exact: true })).toBeVisible()
  await expect(booking.getByText('39.90', { exact: true })).toBeVisible()
  await expect(booking.getByText('2 tickets', { exact: true })).toBeVisible()
})
