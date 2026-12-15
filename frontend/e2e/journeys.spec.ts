import { expect, test, type Page, type TestInfo } from '@playwright/test'
import {
  admin,
  api,
  authenticate,
  booker,
  eventDate,
  fillEvent,
  ids,
  password,
  signIn,
} from './support'

async function capture(page: Page, testInfo: TestInfo, name: string) {
  await page.screenshot({
    path: testInfo.outputPath(name + '.png'),
    fullPage: true,
    animations: 'disabled',
  })
}

test('a new user registers, signs in, restores the session and signs out', async ({
  page,
}, testInfo) => {
  await page.goto('/register')
  await expect(page.getByLabel('Email address')).toBeVisible()
  await capture(page, testInfo, 'registration')
  await page.getByLabel('Name', { exact: true }).fill('Journey User')
  await page.getByLabel('Email address').fill('journey-user@example.com')
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByLabel('Confirm password').fill(password)
  await page.getByRole('button', { name: 'Create an account' }).click()
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByRole('status')).toContainText('Account created.')

  await signIn(page, 'journey-user@example.com')
  await expect(
    page.getByRole('article', { name: 'Harbour Jazz' }),
  ).toBeVisible()
  await page.reload()
  await expect(
    page.getByRole('article', { name: 'Harbour Jazz' }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page).toHaveURL(/\/login$/)
  await page.goto('/my-bookings')
  await expect(page).toHaveURL(/\/login$/)
})

test('an admin manages events and the API rejects duplicate codes and deletion with bookings', async ({
  page,
}, testInfo) => {
  await signIn(page, admin)
  await page.getByRole('link', { name: 'Admin', exact: true }).click()
  const table = page.getByRole('table', { name: 'Upcoming events' })
  await expect(table.getByRole('row', { name: /Harbour Jazz/ })).toBeVisible()
  await capture(page, testInfo, 'admin')
  await page.getByRole('button', { name: 'Create event' }).click()
  let dialog = page.getByRole('dialog', { name: 'Create event' })
  await fillEvent(dialog, 'KEEP-14', 'Persistence Showcase')
  await dialog.getByRole('button', { name: 'Create event' }).click()
  await expect(
    table.getByRole('row', { name: /Persistence Showcase/ }),
  ).toBeVisible()

  await table.getByRole('button', { name: 'Edit Persistence Showcase' }).click()
  dialog = page.getByRole('dialog', { name: 'Edit event' })
  await expect(dialog.getByLabel('Event code')).toHaveValue('KEEP-14')
  await dialog.getByLabel('Event name').fill('Updated Persistence Showcase')
  await dialog.getByLabel('Venue').fill('Grand Studio')
  await dialog.getByRole('button', { name: 'Save changes' }).click()
  const kept = table.getByRole('row', { name: /Updated Persistence Showcase/ })
  await expect(kept.getByRole('cell', { name: 'Grand Studio' })).toBeVisible()

  await kept
    .getByRole('button', { name: 'Add seats to Updated Persistence Showcase' })
    .click()
  dialog = page.getByRole('dialog', { name: 'Add seats' })
  await expect(dialog.getByText('20 seats available')).toBeVisible()
  await dialog.getByLabel('Seats to add').fill('5')
  await dialog.getByRole('button', { name: 'Add seats', exact: true }).click()
  await expect(
    kept.getByRole('cell', { name: '25', exact: true }),
  ).toBeVisible()

  await page.getByRole('button', { name: 'Create event' }).click()
  dialog = page.getByRole('dialog', { name: 'Create event' })
  await fillEvent(dialog, 'KEEP-14', 'Temporary Showcase')
  await dialog.getByRole('button', { name: 'Create event' }).click()
  await expect(dialog.getByText('Event code is already in use.')).toBeVisible()
  await dialog.getByLabel('Event code').fill('DELETE-14')
  await dialog.getByRole('button', { name: 'Create event' }).click()
  const temporary = table.getByRole('row', { name: /Temporary Showcase/ })
  await expect(temporary).toBeVisible()
  await temporary
    .getByRole('button', { name: 'Delete Temporary Showcase' })
    .click()
  dialog = page.getByRole('dialog', { name: 'Delete event?' })
  await dialog
    .getByRole('button', { name: 'Delete event', exact: true })
    .click()
  await expect(page.getByText('Event deleted.')).toBeFocused()
  await expect(temporary).toHaveCount(0)

  await table.getByRole('button', { name: 'Delete Security Workshop' }).click()
  dialog = page.getByRole('dialog', { name: 'Delete event?' })
  await dialog
    .getByRole('button', { name: 'Delete event', exact: true })
    .click()
  await expect(dialog.getByRole('alert')).toContainText(
    'Event has booking history and cannot be deleted.',
  )
  await dialog.getByRole('button', { name: 'Keep event' }).click()
  await expect(
    table.getByRole('row', { name: /Security Workshop/ }),
  ).toBeVisible()
})

test('discovery submits name, location, category, date and price filters to the API', async ({
  page,
}, testInfo) => {
  await signIn(page, booker)
  const jazz = page.getByRole('article', { name: 'Harbour Jazz' })
  const design = page.getByRole('article', { name: 'Design Assembly' })
  await expect(jazz).toBeVisible()
  await expect(design).toBeVisible()
  await capture(page, testInfo, 'discovery')
  await expect(
    page.getByRole('article', { name: 'Past Showcase' }),
  ).toHaveCount(0)

  await page.getByLabel('Event name').fill('jAzZ')
  await page.getByRole('button', { name: 'Apply filters' }).click()
  await expect(design).toHaveCount(0)
  await expect(jazz).toBeVisible()
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await expect(design).toBeVisible()

  await page.getByLabel('Venue').fill('Pier')
  await page.getByLabel('Category').fill('concert')
  await page.getByLabel('Start date').fill(eventDate)
  await page.getByLabel('End date').fill(eventDate)
  await page.getByLabel('Minimum price').fill('19.95')
  await page.getByLabel('Maximum price').fill('19.95')
  const expectedSearch = page.waitForRequest((request) =>
    request.url().startsWith(`${api}/api/events/search?`),
  )
  await page.getByRole('button', { name: 'Apply filters' }).click()
  const url = new URL((await expectedSearch).url())
  expect(Object.fromEntries(url.searchParams)).toEqual({
    venue: 'Pier',
    category: 'concert',
    start_date: eventDate,
    end_date: eventDate,
    min_price: '19.95',
    max_price: '19.95',
  })
  await expect(page.getByRole('article')).toHaveCount(1)
  await expect(jazz).toBeVisible()
  await capture(page, testInfo, 'search')
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await expect(design).toBeVisible()
  await expect(page.getByLabel('Venue')).toBeEmpty()
})

test('booking and cancellation update PostgreSQL inventory and preserve the booking', async ({
  page,
  request,
}, testInfo) => {
  await signIn(page, booker)
  const jazz = page.getByRole('article', { name: 'Harbour Jazz' })
  await expect(jazz.getByText('5 seats available')).toBeVisible()
  const book = jazz.getByRole('button', { name: 'Book Harbour Jazz' })
  await book.click()
  let dialog = page.getByRole('dialog', { name: 'Book Harbour Jazz' })
  await expect(
    dialog.getByRole('button', { name: 'Close dialog' }),
  ).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(book).toBeFocused()

  await book.click()
  const quantity = dialog.getByRole('spinbutton', { name: 'Ticket quantity' })
  await quantity.fill('6')
  await expect(
    dialog.getByRole('button', { name: 'Confirm booking' }),
  ).toBeDisabled()
  await quantity.fill('2')
  await expect(dialog.getByText('39.90', { exact: true })).toBeVisible()
  await capture(page, testInfo, 'booking-dialog')
  await dialog.getByRole('button', { name: 'Confirm booking' }).click()
  await expect(page.getByText(/Booking confirmed.*39\.90/)).toBeVisible()
  await expect(
    page.getByRole('status').filter({ hasText: 'Booking confirmed' }),
  ).toBeFocused()
  await expect(jazz.getByText('3 seats available')).toBeVisible()

  await page.getByRole('link', { name: 'My bookings' }).click()
  const booking = page.getByRole('article', { name: 'Harbour Jazz' })
  await expect(booking.getByText('Confirmed', { exact: true })).toBeVisible()
  await expect(booking.getByText('39.90', { exact: true })).toBeVisible()
  await capture(page, testInfo, 'my-bookings')
  const reference = await booking.getByText(/Booking #/).innerText()
  const bookingId = reference.match(/\d+$/)?.[0]
  expect(bookingId).toBeTruthy()
  await booking
    .getByRole('button', { name: 'Cancel booking for Harbour Jazz' })
    .click()
  dialog = page.getByRole('dialog', { name: 'Cancel booking?' })
  await dialog.getByRole('button', { name: 'Confirm cancellation' }).click()
  await expect(booking.getByText('Cancelled', { exact: true })).toBeVisible()
  await expect(page.getByRole('status')).toBeFocused()
  await capture(page, testInfo, 'cancelled-booking')
  await expect(booking.getByText('39.90', { exact: true })).toBeVisible()
  await expect(
    booking.getByRole('button', { name: 'Cancel booking for Harbour Jazz' }),
  ).toHaveCount(0)

  const headers = await authenticate(request)
  const duplicate = await request.post(
    `${api}/api/bookings/${bookingId}/cancel`,
    { headers },
  )
  expect(duplicate.status()).toBe(409)
  await page.getByRole('link', { name: 'Discover', exact: true }).click()
  await expect(jazz.getByText('5 seats available')).toBeVisible()
})

test('regular users are denied admin writes, foreign cancellations and invalid bookings', async ({
  page,
  request,
}) => {
  await signIn(page, booker)
  await expect(
    page.getByRole('link', { name: 'Admin', exact: true }),
  ).toHaveCount(0)
  await page.goto('/admin')
  await expect(page).toHaveURL(/\/$/)
  await expect(
    page.getByRole('button', { name: 'Book Sold Out Showcase' }),
  ).toBeDisabled()
  await expect(
    page.getByRole('article', { name: 'Past Showcase' }),
  ).toHaveCount(0)
  const headers = await authenticate(request)
  const event = {
    event_code: 'FORBIDDEN',
    name: 'Forbidden Event',
    venue: 'Hall',
    category: 'Music',
    event_datetime: `${eventDate}T18:00:00Z`,
    ticket_price: '10.00',
  }
  const jazzUrl = `${api}/api/events/${ids.jazz}`
  for (const response of [
    await request.post(`${api}/api/events`, {
      headers,
      data: { ...event, seats_available: 1 },
    }),
    await request.put(jazzUrl, { headers, data: event }),
    await request.delete(jazzUrl, { headers }),
    await request.post(`${jazzUrl}/add-seats`, { headers, data: { seats: 1 } }),
    await request.post(`${api}/api/bookings/${ids.otherBooking}/cancel`, {
      headers,
    }),
  ])
    expect(response.status()).toBe(403)
  for (const [id, tickets, detail] of [
    [ids.past, 1, 'Event has already started.'],
    [ids.sold, 1, 'Not enough seats available.'],
  ] as const) {
    const response = await request.post(`${api}/api/events/${id}/book`, {
      headers,
      data: { tickets },
    })
    expect(response.status()).toBe(409)
    expect(await response.json()).toEqual({ detail })
  }
  const overLimit = await request.post(`${jazzUrl}/book`, {
    headers,
    data: { tickets: 6 },
  })
  expect(overLimit.status()).toBe(422)
  const history = await request.get(`${api}/api/bookings/me`, { headers })
  expect(history.status()).toBe(200)
  const bookings = (await history.json()) as { id: number }[]
  expect(bookings.map(({ id }) => String(id))).not.toContain(ids.otherBooking)
})

test('desktop, tablet and mobile stay within the viewport, with keyboard and retry feedback', async ({
  page,
}, testInfo) => {
  let release!: () => void
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(
    `${api}/api/events`,
    async (route) => {
      await gate
      await route.abort()
    },
    { times: 1 },
  )
  await signIn(page, admin)
  await expect(
    page.getByRole('status', { name: 'Loading events' }),
  ).toBeVisible()
  release()
  await expect(page.getByRole('alert')).toContainText('Could not load events.')
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(
    page.getByRole('article', { name: 'Harbour Jazz' }),
  ).toBeVisible()
  await page.reload()
  await expect(
    page.getByRole('article', { name: 'Harbour Jazz' }),
  ).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(
    page.getByRole('link', { name: 'Skip to content' }),
  ).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('main')).toBeFocused()

  for (const width of [1280, 768, 390]) {
    await page.setViewportSize({ width, height: 900 })
    await expect(
      page.getByRole('form', { name: 'Search and filter' }),
    ).toBeVisible()
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(width)
    if (width >= 768) {
      const photoGap = await page
        .getByRole('img', { name: 'Audience at an open-air concert at dusk' })
        .evaluate((photo) =>
          Math.abs(
            photo.closest('.hero')!.clientHeight -
              photo.getBoundingClientRect().height,
          ),
        )
      expect
        .soft(photoGap, `Hero photograph should fill its column at ${width}px`)
        .toBeLessThanOrEqual(1)
    }
    await page.screenshot({
      path: testInfo.outputPath(`discover-${width}.png`),
      fullPage: true,
      animations: 'disabled',
    })
  }
  await page.getByRole('link', { name: 'Admin', exact: true }).click()
  const row = page.getByRole('row', { name: /Harbour Jazz/ })
  for (const width of [1280, 768, 390]) {
    await page.setViewportSize({ width, height: 900 })
    await expect(row).toBeVisible()
    await expect(row).toHaveCSS('display', width >= 1024 ? 'table-row' : 'grid')
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(width)
    if (width >= 1024) {
      const categoryLines = await page
        .getByRole('row', { name: /Design Assembly/ })
        .getByRole('cell', { name: 'Conference', exact: true })
        .evaluate((cell) => {
          const range = document.createRange()
          range.selectNodeContents(cell)
          return [...range.getClientRects()].filter((rect) => rect.width > 0)
            .length
        })
      expect
        .soft(
          categoryLines,
          'A standard category should fit the desktop table column',
        )
        .toBe(1)
    }
    await page.screenshot({
      path: testInfo.outputPath(`admin-${width}.png`),
      fullPage: true,
      animations: 'disabled',
    })
  }
})
