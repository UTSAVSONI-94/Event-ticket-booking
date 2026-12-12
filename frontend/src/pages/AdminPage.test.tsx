import type { AxiosResponse } from 'axios'
import { act, fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test } from 'vitest'
import type { EventView } from '../api/types'
import {
  adapter,
  adminUser,
  eventsAdapter,
  regularUser,
  reply,
  testToken,
  tokenKey,
  visit,
} from '../test-api'

const event: EventView = {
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
const localDate = '2032-06-15T19:30'
const fields = {
  'Event code': 'NEW-12',
  'Event name': 'Design Assembly',
  Venue: 'Town Hall',
  Category: 'Conference',
  'Event date and time': localDate,
  'Ticket price': '24.50',
  'Available seats': '20',
}

function start(role = adminUser) {
  sessionStorage.setItem(tokenKey, testToken())
  adapter.mockImplementation(async (config) => reply(config, role))
  eventsAdapter.mockImplementation(async (config) => reply(config, [event]))
  visit('/admin')
}

function fill(
  dialog: ReturnType<typeof within>,
  values: Record<string, string>,
) {
  for (const [label, value] of Object.entries(values)) {
    fireEvent.change(dialog.getByLabelText(label, { exact: true }), {
      target: { value },
    })
  }
}

async function open(action: string, title: string) {
  const user = userEvent.setup()
  await user.click(await screen.findByRole('button', { name: action }))
  return { user, dialog: within(screen.getByRole('dialog', { name: title })) }
}

test('admin sees the event table and management actions', async () => {
  start()
  const table = within(
    await screen.findByRole('table', { name: 'Upcoming events' }),
  )
  const row = within(table.getByRole('row', { name: /Harbour Jazz/ }))
  for (const value of [
    'JAZZ-31',
    'Harbour Jazz',
    'Pier Hall',
    'Concert',
    '19.95',
    '3',
  ]) {
    expect(row.getByText(value, { exact: true })).toBeVisible()
  }
  expect(row.getByRole('time')).toHaveAttribute(
    'datetime',
    event.event_datetime,
  )
  for (const name of [
    'Edit Harbour Jazz',
    'Add seats to Harbour Jazz',
    'Delete Harbour Jazz',
  ]) {
    expect(row.getByRole('button', { name })).toBeEnabled()
  }
  expect(screen.getByRole('link', { name: 'Admin' })).toBeVisible()
  expect(eventsAdapter.mock.calls[0][0].url).toBe('/api/events')
})

test('regular users cannot navigate directly to the admin page', async () => {
  start(regularUser)
  expect(
    await screen.findByRole('heading', { name: 'Find your next event' }),
  ).toBeVisible()
  expect(screen.queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument()
  expect(
    screen.queryByRole('button', { name: 'Create event' }),
  ).not.toBeInTheDocument()
})

test('creates an event with a timezone-aware timestamp and reloads events', async () => {
  start()
  const { user, dialog } = await open('Create event', 'Create event')
  const created = { ...event, id: 32, name: fields['Event name'] }
  eventsAdapter.mockImplementation(async (config) => {
    if (config.method === 'post') {
      expect(config.url).toBe('/api/events')
      expect(JSON.parse(config.data)).toEqual({
        event_code: 'NEW-12',
        name: 'Design Assembly',
        venue: 'Town Hall',
        category: 'Conference',
        event_datetime: new Date(localDate).toISOString(),
        ticket_price: '24.50',
        seats_available: 20,
      })
      return reply(config, created, 201)
    }
    return reply(config, [event, created])
  })
  fill(dialog, fields)
  await user.click(dialog.getByRole('button', { name: 'Create event' }))
  expect(await screen.findByText('Event created.')).toBeVisible()
  expect(
    await screen.findByRole('row', { name: /Design Assembly/ }),
  ).toBeVisible()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

test('validates all required event fields, precision and integer inventory before sending', async () => {
  start()
  const { user, dialog } = await open('Create event', 'Create event')
  fill(dialog, {
    'Event name': ' ',
    'Ticket price': '-1.123',
    'Available seats': '1.5',
  })
  await user.click(dialog.getByRole('button', { name: 'Create event' }))
  for (const label of Object.keys(fields)) {
    expect(dialog.getByLabelText(label, { exact: true })).toHaveAttribute(
      'aria-invalid',
      'true',
    )
  }
  expect(
    eventsAdapter.mock.calls.filter(([config]) => config.method === 'post'),
  ).toHaveLength(0)
})

test('edit prepopulates the details, omits inventory, and preserves an unchanged timestamp', async () => {
  start()
  const { user, dialog } = await open('Edit Harbour Jazz', 'Edit event')
  const changed = { ...event, name: 'Harbour Jazz Live' }
  for (const [label, value] of Object.entries({
    'Event code': event.event_code,
    'Event name': event.name,
    Venue: event.venue,
    Category: event.category,
    'Ticket price': event.ticket_price,
  }))
    expect(dialog.getByLabelText(label, { exact: true })).toHaveValue(value)
  expect(dialog.getByLabelText('Event date and time')).not.toHaveValue('')
  expect(dialog.queryByLabelText('Available seats')).not.toBeInTheDocument()
  expect(dialog.getByText(/Use Add seats to increase inventory/)).toBeVisible()
  eventsAdapter.mockImplementation(async (config) => {
    if (config.method === 'put') {
      expect(config.url).toBe('/api/events/31')
      expect(JSON.parse(config.data)).toEqual({
        event_code: event.event_code,
        name: changed.name,
        venue: event.venue,
        category: event.category,
        event_datetime: event.event_datetime,
        ticket_price: event.ticket_price,
      })
      return reply(config, changed)
    }
    return reply(config, [changed])
  })
  fill(dialog, { 'Event name': changed.name })
  await user.click(dialog.getByRole('button', { name: 'Save changes' }))
  expect(await screen.findByText('Event updated.')).toBeVisible()
  expect(
    await screen.findByRole('row', { name: /Harbour Jazz Live/ }),
  ).toBeVisible()
})

test.each([
  ['Create event', 'Create event', 'Create event'],
  ['Edit Harbour Jazz', 'Edit event', 'Save changes'],
])(
  '%s shows the backend duplicate code error',
  async (action, title, submit) => {
    start()
    const { user, dialog } = await open(action, title)
    if (title === 'Create event') fill(dialog, fields)
    eventsAdapter.mockImplementation(async (config) =>
      reply(config, { detail: 'Event code is already in use.' }, 409),
    )
    await user.click(dialog.getByRole('button', { name: submit }))
    expect(
      await dialog.findByText('Event code is already in use.'),
    ).toBeVisible()
    expect(dialog.getByLabelText('Event code')).toHaveAccessibleDescription(
      'Event code is already in use.',
    )
  },
)

test('shows backend validation errors on the edit field', async () => {
  start()
  const { user, dialog } = await open('Edit Harbour Jazz', 'Edit event')
  eventsAdapter.mockImplementation(async (config) =>
    reply(
      config,
      {
        detail: [
          {
            loc: ['body', 'venue'],
            msg: 'Enter a valid venue.',
            type: 'value_error',
          },
        ],
      },
      422,
    ),
  )
  await user.click(dialog.getByRole('button', { name: 'Save changes' }))
  expect(await dialog.findByText('Enter a valid venue.')).toBeVisible()
  expect(dialog.getByLabelText('Venue')).toHaveAttribute('aria-invalid', 'true')
})

test('requires deletion confirmation and keeps the event visible until success', async () => {
  start()
  const { user, dialog } = await open('Delete Harbour Jazz', 'Delete event?')
  expect(dialog.getByText(/Harbour Jazz/)).toBeVisible()
  await user.click(dialog.getByRole('button', { name: 'Keep event' }))
  expect(
    eventsAdapter.mock.calls.filter(([config]) => config.method === 'delete'),
  ).toHaveLength(0)
  const { dialog: reopened } = await open(
    'Delete Harbour Jazz',
    'Delete event?',
  )
  let complete!: () => void
  eventsAdapter.mockImplementation((config) => {
    if (config.method === 'delete') {
      expect(config.url).toBe('/api/events/31')
      return new Promise<AxiosResponse>((resolve) => {
        complete = () => resolve(reply(config, undefined, 204))
      })
    }
    return Promise.resolve(reply(config, []))
  })
  const confirm = reopened.getByRole('button', { name: 'Delete event' })
  await user.click(confirm)
  expect(confirm).toBeDisabled()
  await user.click(confirm)
  expect(
    eventsAdapter.mock.calls.filter(([config]) => config.method === 'delete'),
  ).toHaveLength(1)
  expect(screen.getByRole('row', { name: /Harbour Jazz/ })).toBeVisible()
  await act(async () => complete())
  expect(await screen.findByText('Event deleted.')).toBeVisible()
  expect(
    await screen.findByRole('heading', { name: 'No upcoming events' }),
  ).toBeVisible()
})

test('keeps an event when the backend refuses deletion due to booking history', async () => {
  start()
  const { user, dialog } = await open('Delete Harbour Jazz', 'Delete event?')
  eventsAdapter.mockImplementation(async (config) =>
    reply(
      config,
      { detail: 'Event has booking history and cannot be deleted.' },
      409,
    ),
  )
  await user.click(dialog.getByRole('button', { name: 'Delete event' }))
  expect(await dialog.findByRole('alert')).toHaveTextContent(
    'Event has booking history and cannot be deleted.',
  )
  expect(screen.getByRole('row', { name: /Harbour Jazz/ })).toBeVisible()
})

test('add seats validates a positive integer and reloads the current inventory', async () => {
  start()
  const { user, dialog } = await open('Add seats to Harbour Jazz', 'Add seats')
  expect(dialog.getByText('3 seats available')).toBeVisible()
  for (const value of ['0', '-1', '1.5', '2147483648']) {
    fill(dialog, { 'Seats to add': value })
    await user.click(dialog.getByRole('button', { name: 'Add seats' }))
    expect(dialog.getByLabelText('Seats to add')).toHaveAttribute(
      'aria-invalid',
      'true',
    )
  }
  expect(
    eventsAdapter.mock.calls.filter(([config]) => config.method === 'post'),
  ).toHaveLength(0)
  eventsAdapter.mockImplementation(async (config) => {
    const updated = { ...event, seats_available: 8 }
    if (config.method === 'post') {
      expect(config.url).toBe('/api/events/31/add-seats')
      expect(JSON.parse(config.data)).toEqual({ seats: 5 })
      return reply(config, updated)
    }
    return reply(config, [updated])
  })
  fill(dialog, { 'Seats to add': '5' })
  await user.click(dialog.getByRole('button', { name: 'Add seats' }))
  expect(await screen.findByText('Seats added.')).toBeVisible()
  expect(await screen.findByRole('cell', { name: '8' })).toBeVisible()
})

test('shows backend 403 for an admin write without discarding the session', async () => {
  start()
  const { user, dialog } = await open('Edit Harbour Jazz', 'Edit event')
  eventsAdapter.mockImplementation(async (config) =>
    reply(config, { detail: 'Administrator access required.' }, 403),
  )
  await user.click(dialog.getByRole('button', { name: 'Save changes' }))
  expect(await dialog.findByRole('alert')).toHaveTextContent(
    'Administrator access required.',
  )
  expect(sessionStorage.getItem(tokenKey)).not.toBeNull()
  expect(screen.getByRole('row', { name: /Harbour Jazz/ })).toBeVisible()
})

test('reports and retries a failed event-list request', async () => {
  start()
  eventsAdapter.mockRejectedValueOnce(new Error('Network error'))
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Could not load events.',
  )
  await userEvent
    .setup()
    .click(screen.getByRole('button', { name: 'Try again' }))
  expect(await screen.findByRole('row', { name: /Harbour Jazz/ })).toBeVisible()
})

test('keeps the form available after a failed mutation', async () => {
  start()
  const { user, dialog } = await open('Create event', 'Create event')
  fill(dialog, fields)
  eventsAdapter.mockRejectedValueOnce(new Error('Network error'))
  await user.click(dialog.getByRole('button', { name: 'Create event' }))
  expect(await dialog.findByRole('alert')).toHaveTextContent(
    'Could not save the event.',
  )
  expect(dialog.getByLabelText('Event name')).toHaveValue(fields['Event name'])
  expect(dialog.getByRole('button', { name: 'Create event' })).toBeEnabled()
})
