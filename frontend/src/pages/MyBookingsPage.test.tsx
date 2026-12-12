import type { AxiosResponse } from 'axios'
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test } from 'vitest'
import type { BookingHistoryView } from '../api/types'
import {
  adapter,
  bookingsAdapter,
  eventsAdapter,
  regularUser,
  reply,
  testToken,
  tokenKey,
  visit,
} from '../test-api'

const now = Date.now()
const future = new Date(now + 86_400_000).toISOString()
const past = new Date(now - 86_400_000).toISOString()
const booking: BookingHistoryView = {
  id: 48,
  user_id: regularUser.id,
  event_id: 31,
  tickets: 2,
  total_price: '39.90',
  booked_at: past,
  status: 'confirmed',
  event: {
    id: 31,
    name: 'Harbour Jazz',
    event_code: 'JAZZ-31',
    venue: 'Pier Hall',
    category: 'Concert',
    event_datetime: future,
  },
}

const cancelled: BookingHistoryView = {
  ...booking,
  id: 49,
  status: 'cancelled',
  event: { ...booking.event, name: 'Chamber Night' },
}

function start(bookings: BookingHistoryView[] = [booking]) {
  sessionStorage.setItem(tokenKey, testToken())
  adapter.mockImplementation(async (config) => reply(config, regularUser))
  bookingsAdapter.mockImplementation(async (config) => reply(config, bookings))
  visit('/my-bookings')
}

async function openCancellation() {
  const user = userEvent.setup()
  await user.click(
    await screen.findByRole('button', {
      name: 'Cancel booking for Harbour Jazz',
    }),
  )
  const dialog = within(screen.getByRole('dialog', { name: 'Cancel booking?' }))
  return { user, dialog }
}

test('renders the authenticated history, status, local dates, and the original total', async () => {
  start([cancelled, booking])
  const card = within(
    await screen.findByRole('article', { name: 'Harbour Jazz' }),
  )
  expect(card.getByText('Booking #48')).toBeVisible()
  expect(card.getByText('Pier Hall')).toBeVisible()
  expect(card.getByText('Confirmed')).toBeVisible()
  expect(card.getByText('2 tickets')).toBeVisible()
  expect(card.getByText('39.90')).toBeVisible()
  expect(
    card.getAllByRole('time').map((time) => time.getAttribute('datetime')),
  ).toEqual([future, past])
  expect(
    within(screen.getByRole('article', { name: 'Chamber Night' })).getByText(
      'Cancelled',
    ),
  ).toBeVisible()
  const request = bookingsAdapter.mock.calls[0][0]
  expect(request.url).toBe('/api/bookings/me')
  expect(request.headers.get('Authorization')).toBe(
    `Bearer ${sessionStorage.getItem(tokenKey)}`,
  )
  expect(eventsAdapter).not.toHaveBeenCalled()
})

test('shows empty history with a link to discover events', async () => {
  start([])
  expect(
    await screen.findByRole('heading', { name: 'No bookings yet' }),
  ).toBeVisible()
  expect(screen.getByRole('link', { name: 'Explore events' })).toHaveAttribute(
    'href',
    '/',
  )
  expect(screen.queryByRole('article')).not.toBeInTheDocument()
})

test('shows loading, handles a history network error, and retries', async () => {
  start()
  let fail!: (error: Error) => void
  bookingsAdapter.mockImplementationOnce(
    () =>
      new Promise((_resolve, reject) => {
        fail = reject
      }),
  )
  expect(await screen.findByText('Loading bookings…')).toBeVisible()
  await waitFor(() => expect(fail).toBeTypeOf('function'))
  await act(async () => fail(new Error('Network error')))
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Could not load your bookings.',
  )
  await userEvent
    .setup()
    .click(screen.getByRole('button', { name: 'Try again' }))
  expect(
    await screen.findByRole('article', { name: 'Harbour Jazz' }),
  ).toBeVisible()
})

test('shows cancellation only for a confirmed booking before its start', async () => {
  start([
    booking,
    cancelled,
    {
      ...booking,
      id: 50,
      event: { ...booking.event, name: 'Past event', event_datetime: past },
    },
    {
      ...booking,
      id: 51,
      event: {
        ...booking.event,
        name: 'Starting event',
        event_datetime: new Date(now).toISOString(),
      },
    },
  ])
  await screen.findByRole('article', { name: 'Starting event' })
  expect(
    screen.getAllByRole('button', { name: /^Cancel booking for/ }),
  ).toHaveLength(1)
  expect(
    screen.getByRole('button', { name: 'Cancel booking for Harbour Jazz' }),
  ).toBeEnabled()
})

test('opens a confirmation dialog and can keep a booking without submitting', async () => {
  start()
  const { user, dialog } = await openCancellation()
  expect(dialog.getByText(/Harbour Jazz/)).toBeVisible()
  expect(dialog.getByText(/Booking #48/)).toBeVisible()
  await user.click(dialog.getByRole('button', { name: 'Keep booking' }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(screen.getByText('Confirmed')).toBeVisible()
  expect(
    bookingsAdapter.mock.calls.filter(([config]) => config.method === 'post'),
  ).toHaveLength(0)
})

test('cancels once, preserves history and price, then reloads restored seats on discovery', async () => {
  start()
  const { user, dialog } = await openCancellation()
  let finish!: () => void
  let seats = 1
  bookingsAdapter.mockImplementation((config) => {
    expect(config.url).toBe('/api/bookings/48/cancel')
    expect(config.method).toBe('post')
    expect(config.data).toBeUndefined()
    return new Promise<AxiosResponse>((resolve) => {
      finish = () => {
        seats += booking.tickets
        resolve(reply(config, { ...booking, status: 'cancelled' }))
      }
    })
  })
  eventsAdapter.mockImplementation(async (config) =>
    reply(config, [
      {
        ...booking.event,
        seats_available: seats,
        ticket_price: '50.00',
        created_at: past,
        updated_at: past,
      },
    ]),
  )
  const confirm = dialog.getByRole('button', { name: 'Confirm cancellation' })
  await user.click(confirm)
  expect(confirm).toBeDisabled()
  expect(confirm).toHaveAttribute('aria-busy', 'true')
  await user.click(confirm)
  expect(
    bookingsAdapter.mock.calls.filter(([config]) => config.method === 'post'),
  ).toHaveLength(1)
  expect(screen.getByText('Confirmed')).toBeVisible()

  await act(async () => finish())
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(screen.getByRole('status')).toHaveTextContent('Booking #48 cancelled.')
  expect(screen.getByRole('status')).toHaveFocus()
  const updated = within(screen.getByRole('article', { name: 'Harbour Jazz' }))
  expect(updated.getByText('Cancelled')).toBeVisible()
  expect(updated.getByText('39.90')).toBeVisible()
  expect(
    updated.queryByRole('button', { name: /^Cancel booking for/ }),
  ).not.toBeInTheDocument()

  await user.click(screen.getByRole('link', { name: 'Discover' }))
  const event = within(
    await screen.findByRole('article', { name: 'Harbour Jazz' }),
  )
  expect(event.getByText('3 seats available')).toBeVisible()
  expect(event.getByText('50.00')).toBeVisible()
  expect(eventsAdapter.mock.calls[0][0].url).toBe('/api/events')
})

test.each([
  [
    'Booking is already cancelled.',
    { ...booking, status: 'cancelled' as const },
  ],
  [
    'Event has already started.',
    { ...booking, event: { ...booking.event, event_datetime: past } },
  ],
])(
  'shows backend conflict %s and reconciles eligibility with history',
  async (detail, fresh) => {
    start()
    const { user, dialog } = await openCancellation()
    bookingsAdapter.mockImplementation(async (config) =>
      config.method === 'post'
        ? reply(config, { detail }, 409)
        : reply(config, [fresh]),
    )
    await user.click(
      dialog.getByRole('button', { name: 'Confirm cancellation' }),
    )
    expect(await dialog.findByRole('alert')).toHaveTextContent(detail)
    await waitFor(() =>
      expect(bookingsAdapter.mock.calls.at(-1)?.[0].url).toBe(
        '/api/bookings/me',
      ),
    )
    expect(
      dialog.getByRole('button', { name: 'Confirm cancellation' }),
    ).toBeDisabled()
    await user.click(dialog.getByRole('button', { name: 'Keep booking' }))
    expect(
      screen.queryByRole('button', { name: /^Cancel booking for/ }),
    ).not.toBeInTheDocument()
  },
)

test('a failed cancellation request keeps the booking confirmed and shows the error', async () => {
  start()
  const { user, dialog } = await openCancellation()
  bookingsAdapter.mockRejectedValueOnce(new Error('Network error'))
  await user.click(dialog.getByRole('button', { name: 'Confirm cancellation' }))
  expect(await dialog.findByRole('alert')).toHaveTextContent(
    'Could not cancel your booking.',
  )
  expect(
    dialog.getByRole('button', { name: 'Confirm cancellation' }),
  ).toBeEnabled()
  expect(screen.getByText('Confirmed')).toBeVisible()
})
