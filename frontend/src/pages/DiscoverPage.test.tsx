import type { AxiosResponse } from 'axios'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test } from 'vitest'
import type { EventView } from '../api/types'
import {
  adapter,
  eventsAdapter,
  regularUser,
  reply,
  testToken,
  tokenKey,
  visit,
} from '../test-api'

const concert: EventView = {
  id: 31,
  name: 'Harbour Jazz',
  event_code: 'JAZZ-31',
  venue: 'Pier Hall',
  category: 'Concert',
  event_datetime: new Date(Date.now() + 86_400_000).toISOString(),
  seats_available: 3,
  ticket_price: '19.95',
  created_at: '2026-01-01T12:00:00Z',
  updated_at: '2026-01-01T12:00:00Z',
}

function start(events = [concert]) {
  sessionStorage.setItem(tokenKey, testToken())
  adapter.mockImplementation(async (config) => reply(config, regularUser))
  eventsAdapter.mockImplementation(async (config) => reply(config, events))
  visit('/')
}

async function openBooking() {
  const user = userEvent.setup()
  await user.click(
    await screen.findByRole('button', { name: 'Book Harbour Jazz' }),
  )
  return {
    user,
    dialog: within(screen.getByRole('dialog', { name: 'Book Harbour Jazz' })),
  }
}

test('loads actual upcoming-event cards with catalogue fields and a machine-readable time', async () => {
  start()
  const card = within(
    await screen.findByRole('article', { name: 'Harbour Jazz' }),
  )
  expect(card.getByText('JAZZ-31')).toBeVisible()
  expect(card.getByText('Pier Hall')).toBeVisible()
  expect(card.getByText('Concert')).toBeVisible()
  expect(card.getByText('19.95')).toBeVisible()
  expect(card.getByText('3 seats available')).toBeVisible()
  expect(card.getByRole('time')).toHaveAttribute(
    'datetime',
    concert.event_datetime,
  )
  expect(card.getByRole('button', { name: 'Book Harbour Jazz' })).toBeEnabled()
  expect(eventsAdapter.mock.calls[0][0].url).toBe('/api/events')
})

test('submits combined search parameters and clears back to the unfiltered list', async () => {
  start()
  await screen.findByRole('article', { name: 'Harbour Jazz' })
  const match = { ...concert, id: 32, name: 'Filtered concert' }
  eventsAdapter.mockImplementation(async (config) =>
    config.url === '/api/events/search'
      ? reply(config, [match])
      : reply(config, [concert]),
  )
  for (const [label, value] of Object.entries({
    'Event name': 'jazz',
    Venue: 'Pier',
    Category: 'concert',
    'Start date': '2030-02-01',
    'End date': '2030-02-05',
    'Minimum price': '10.01',
    'Maximum price': '20.05',
  })) {
    fireEvent.change(screen.getByLabelText(label, { exact: true }), {
      target: { value },
    })
  }
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'Apply filters' }))
  expect(await screen.findByRole('article', { name: match.name })).toBeVisible()
  expect(eventsAdapter.mock.calls.at(-1)?.[0]).toMatchObject({
    url: '/api/events/search',
    params: {
      name: 'jazz',
      venue: 'Pier',
      category: 'concert',
      start_date: '2030-02-01',
      end_date: '2030-02-05',
      min_price: '10.01',
      max_price: '20.05',
    },
  })
  await user.click(screen.getByRole('button', { name: 'Clear filters' }))
  expect(
    await screen.findByRole('article', { name: 'Harbour Jazz' }),
  ).toBeVisible()
  expect(screen.getByLabelText('Event name')).toHaveValue('')
  expect(eventsAdapter.mock.calls.at(-1)?.[0].url).toBe('/api/events')
})

test('rejects reversed dates, reversed prices, and invalid price input before searching', async () => {
  start()
  await screen.findByRole('article', { name: 'Harbour Jazz' })
  const set = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } })
  set('Start date', '2030-04-08')
  set('End date', '2030-04-01')
  set('Minimum price', '10.01')
  set('Maximum price', '10.00')
  const apply = screen.getByRole('button', { name: 'Apply filters' })
  const user = userEvent.setup()
  await user.click(apply)
  expect(screen.getByLabelText('End date')).toHaveAccessibleDescription(
    'End date must be on or after the start date.',
  )
  expect(screen.getByLabelText('Maximum price')).toHaveAccessibleDescription(
    'Maximum price must be at least the minimum price.',
  )
  set('Minimum price', '-1')
  await user.click(apply)
  expect(screen.getByLabelText('Minimum price')).toHaveAccessibleDescription(
    'Enter a non-negative amount.',
  )
  expect(eventsAdapter).toHaveBeenCalledTimes(1)
})

test('superseded search responses do not overwrite newer matches', async () => {
  start()
  await screen.findByRole('article', { name: 'Harbour Jazz' })
  let resolveOld!: () => void
  eventsAdapter.mockImplementation((config) => {
    if (config.params.name === 'old') {
      return new Promise<AxiosResponse>((resolve) => {
        resolveOld = () =>
          resolve(reply(config, [{ ...concert, name: 'Stale result' }]))
      })
    }
    return Promise.resolve(
      reply(config, [{ ...concert, name: 'Latest result' }]),
    )
  })
  const apply = screen.getByRole('button', { name: 'Apply filters' })
  const user = userEvent.setup()
  fireEvent.change(screen.getByLabelText('Event name'), {
    target: { value: 'old' },
  })
  await user.click(apply)
  await waitFor(() => expect(resolveOld).toBeTypeOf('function'))
  const earlierRequest = eventsAdapter.mock.calls.at(-1)?.[0]
  fireEvent.change(screen.getByLabelText('Event name'), {
    target: { value: 'new' },
  })
  await user.click(apply)
  expect(
    await screen.findByRole('article', { name: 'Latest result' }),
  ).toBeVisible()
  await act(async () => resolveOld())
  expect(earlierRequest?.signal?.aborted).toBe(true)
  expect(screen.queryByText('Stale result')).not.toBeInTheDocument()
})

test('shows an empty state when the search has no matches', async () => {
  start()
  await screen.findByRole('article', { name: 'Harbour Jazz' })
  eventsAdapter.mockImplementation(async (config) => reply(config, []))
  await userEvent
    .setup()
    .type(screen.getByLabelText('Event name'), 'No matches')
  await userEvent
    .setup()
    .click(screen.getByRole('button', { name: 'Apply filters' }))
  expect(
    await screen.findByRole('heading', {
      name: 'No events match your filters',
    }),
  ).toBeVisible()
})

test('shows a loading skeleton, reports catalogue network errors, and retries', async () => {
  start()
  let fail!: (error: Error) => void
  eventsAdapter.mockImplementationOnce(
    () =>
      new Promise((_resolve, reject) => {
        fail = reject
      }),
  )
  expect(
    await screen.findByRole('status', { name: 'Loading events' }),
  ).toBeVisible()
  await waitFor(() => expect(fail).toBeTypeOf('function'))
  await act(async () => fail(new Error('Network error')))
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Could not load events.',
  )
  await userEvent
    .setup()
    .click(screen.getByRole('button', { name: 'Try again' }))
  expect(
    await screen.findByRole('article', { name: 'Harbour Jazz' }),
  ).toBeVisible()
})

test('disables booking for sold-out and already-started events', async () => {
  start([
    { ...concert, name: 'Sold event', seats_available: 0 },
    {
      ...concert,
      id: 32,
      name: 'Started event',
      event_datetime: new Date(Date.now() - 60_000).toISOString(),
    },
  ])
  expect(
    await screen.findByRole('button', { name: 'Book Sold event' }),
  ).toBeDisabled()
  expect(
    screen.getByRole('button', { name: 'Book Started event' }),
  ).toBeDisabled()
  expect(screen.getByText('Sold out')).toBeVisible()
  expect(screen.getByText('Event started')).toBeVisible()
})

test('validates quantity and computes the expected total with exact decimal arithmetic', async () => {
  start()
  const { dialog } = await openBooking()
  const quantity = dialog.getByRole('spinbutton', { name: 'Ticket quantity' })
  const confirm = dialog.getByRole('button', { name: 'Confirm booking' })
  expect(quantity).toHaveAttribute('max', '3')
  expect(dialog.getByText('Pier Hall')).toBeVisible()
  expect(dialog.getAllByText('19.95')).toHaveLength(2)

  for (const value of ['0', '-1', '1.5', '4', '']) {
    fireEvent.change(quantity, { target: { value } })
    expect(confirm).toBeDisabled()
    expect(quantity).toHaveAttribute('aria-invalid', 'true')
  }
  fireEvent.change(quantity, { target: { value: '3' } })
  expect(dialog.getByText('59.85')).toBeVisible()
  expect(confirm).toBeEnabled()
  expect(eventsAdapter).toHaveBeenCalledTimes(1)
})

test('shows the five-ticket limit and blocks submitting a sixth ticket', async () => {
  start([{ ...concert, seats_available: 12 }])
  const { user, dialog } = await openBooking()
  const quantity = dialog.getByRole('spinbutton', { name: 'Ticket quantity' })
  const confirm = dialog.getByRole('button', { name: 'Confirm booking' })

  expect(quantity).toHaveAttribute('max', '5')
  expect(quantity).toHaveAccessibleDescription('Maximum 5 tickets per booking.')
  fireEvent.change(quantity, { target: { value: '6' } })
  expect(
    dialog.getByText('Book no more than 5 tickets at a time.'),
  ).toBeVisible()
  expect(confirm).toBeDisabled()
  await user.click(confirm)
  expect(eventsAdapter).toHaveBeenCalledTimes(1)

  fireEvent.change(quantity, { target: { value: '5' } })
  expect(dialog.getByText('99.75')).toBeVisible()
  expect(confirm).toBeEnabled()
})

test('successful booking uses the server total, avoids optimistic changes, and reloads inventory', async () => {
  start()
  const { user, dialog } = await openBooking()
  fireEvent.change(
    dialog.getByRole('spinbutton', { name: 'Ticket quantity' }),
    { target: { value: '2' } },
  )
  let confirmRequest!: () => void
  eventsAdapter.mockImplementation((config) => {
    if (config.method === 'post') {
      expect(config.url).toBe('/api/events/31/book')
      expect(JSON.parse(config.data)).toEqual({ tickets: 2 })
      return new Promise<AxiosResponse>((resolve) => {
        confirmRequest = () =>
          resolve(reply(config, { total_price: '40.00', tickets: 2 }, 201))
      })
    }
    return Promise.resolve(reply(config, [{ ...concert, seats_available: 1 }]))
  })
  const confirm = dialog.getByRole('button', { name: 'Confirm booking' })
  await user.click(confirm)
  expect(confirm).toBeDisabled()
  expect(confirm).toHaveAttribute('aria-busy', 'true')
  expect(
    within(screen.getByRole('article', { name: 'Harbour Jazz' })).getByText(
      '3 seats available',
    ),
  ).toBeVisible()
  await user.click(confirm)
  expect(
    eventsAdapter.mock.calls.filter(([request]) => request.method === 'post'),
  ).toHaveLength(1)
  await act(async () => confirmRequest())
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(screen.getByText(/Booking confirmed.*40\.00/)).toBeVisible()
  expect(await screen.findByText('1 seat available')).toBeVisible()
})

test('focuses the confirmation when booking the last available seat', async () => {
  const lastSeat = { ...concert, seats_available: 1 }
  start([lastSeat])
  const { user, dialog } = await openBooking()
  eventsAdapter.mockImplementation(async (config) =>
    config.method === 'post'
      ? reply(config, { total_price: '19.95', tickets: 1 }, 201)
      : reply(config, [{ ...lastSeat, seats_available: 0 }]),
  )

  await user.click(dialog.getByRole('button', { name: 'Confirm booking' }))

  expect(await screen.findByText('Sold out')).toBeVisible()
  const confirmation = screen.getByText(/Booking confirmed.*19\.95/)
  expect(confirmation.closest('[role="status"]')).toHaveFocus()
})

test('shows the backend booking conflict and refreshes the active search', async () => {
  start()
  await screen.findByRole('article', { name: 'Harbour Jazz' })
  const user = userEvent.setup()
  await user.type(screen.getByLabelText('Event name'), 'jazz')
  await user.click(screen.getByRole('button', { name: 'Apply filters' }))
  await waitFor(() =>
    expect(eventsAdapter.mock.calls.at(-1)?.[0].url).toBe('/api/events/search'),
  )
  const { dialog } = await openBooking()
  eventsAdapter.mockImplementation(async (config) =>
    config.method === 'post'
      ? reply(config, { detail: 'Not enough seats available.' }, 409)
      : reply(config, [{ ...concert, seats_available: 0 }]),
  )
  await user.click(dialog.getByRole('button', { name: 'Confirm booking' }))
  expect(await dialog.findByRole('alert')).toHaveTextContent(
    'Not enough seats available.',
  )
  expect(await screen.findByText('Sold out')).toBeVisible()
  expect(dialog.getByRole('button', { name: 'Confirm booking' })).toBeDisabled()
  expect(eventsAdapter.mock.calls.at(-1)?.[0]).toMatchObject({
    url: '/api/events/search',
    params: { name: 'jazz' },
  })
})

test('keeps the dialog open and shows an error when a booking request fails on the network', async () => {
  start()
  const { user, dialog } = await openBooking()
  eventsAdapter.mockRejectedValueOnce(new Error('Network error'))
  await user.click(dialog.getByRole('button', { name: 'Confirm booking' }))
  expect(await dialog.findByRole('alert')).toHaveTextContent(
    'Could not confirm your booking.',
  )
  expect(dialog.getByRole('button', { name: 'Confirm booking' })).toBeEnabled()
})
