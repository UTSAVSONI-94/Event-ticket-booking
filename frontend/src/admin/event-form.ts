import type {
  CreateEventRequest,
  EventDetailsRequest,
  EventView,
} from '../api/types'

export type EventField = keyof CreateEventRequest
export type FormField = EventField | 'seats'
export type FieldErrors = Partial<Record<FormField, string>>
export type EventForm = Record<EventField, string>

const maxInteger = 2_147_483_647

export const eventTextFields = [
  ['event_code', 'Event code'],
  ['name', 'Event name'],
  ['venue', 'Venue'],
  ['category', 'Category'],
] as const

export function localDateInput(date: Date) {
  const pad = (value: number) => String(value).padStart(2, '0')
  const year = String(date.getFullYear()).padStart(4, '0')
  return `${year}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function initialEventForm(event?: EventView): EventForm {
  return {
    event_code: event?.event_code ?? '',
    name: event?.name ?? '',
    venue: event?.venue ?? '',
    category: event?.category ?? '',
    event_datetime: event ? localDateInput(new Date(event.event_datetime)) : '',
    ticket_price: event?.ticket_price ?? '',
    seats_available: '',
  }
}

export function integerSeats(value: string, minimum: number) {
  if (!/^\d+$/.test(value)) return null
  const count = Number(value)
  return Number.isInteger(count) && count >= minimum && count <= maxInteger
    ? count
    : null
}

export function prepareEvent(
  values: EventForm,
  original?: EventView,
): {
  errors: FieldErrors
  payload?: EventDetailsRequest | CreateEventRequest
} {
  const errors: FieldErrors = {}
  const text = {
    event_code: values.event_code.trim(),
    name: values.name.trim(),
    venue: values.venue.trim(),
    category: values.category.trim(),
  }
  for (const [field, label] of eventTextFields) {
    if (!text[field] || text[field].includes('\0'))
      errors[field] = `Enter a valid ${label.toLowerCase()}.`
  }
  if (!errors.event_code && Array.from(text.event_code).length > 128) {
    errors.event_code = 'Use at most 128 characters.'
  }

  const price = values.ticket_price.trim()
  if (
    !/^(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/.test(price) ||
    price.split('.')[0].replace(/^0+/, '').length > 10
  ) {
    errors.ticket_price =
      'Enter a non-negative price with up to two decimal places and ten digits before the decimal.'
  }

  const localValue = values.event_datetime
  const date = new Date(localValue)
  const sameStart =
    original && localValue === localDateInput(new Date(original.event_datetime))
  if (
    !sameStart &&
    (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(localValue) ||
      localValue.startsWith('0000-') ||
      !Number.isFinite(date.getTime()) ||
      localDateInput(date) !== localValue)
  ) {
    errors.event_datetime =
      'Choose a valid date and time in your local timezone.'
  }

  const seats = integerSeats(values.seats_available, 0)
  if (!original && seats === null)
    errors.seats_available = 'Enter a whole number from 0 to 2,147,483,647.'
  if (Object.keys(errors).length) return { errors }

  const details = {
    ...text,
    event_datetime: sameStart ? original.event_datetime : date.toISOString(),
    ticket_price: price,
  }
  if (original) return { errors, payload: details }
  if (seats === null) return { errors }
  return { errors, payload: { ...details, seats_available: seats } }
}
