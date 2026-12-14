import { isAxiosError, type AxiosRequestConfig } from 'axios'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { apiClient } from '../api/client'
import type { ApiErrorResponse } from '../api/types'
import { Button } from '../components/Button'
import { Dialog } from '../components/Dialog'
import { ErrorState } from '../components/Feedback'
import { FormInput } from '../components/FormInput'
import { seatLabel } from '../events/presentation'
import type { EventAction } from './AdminEventTable'
import {
  eventTextFields,
  initialEventForm,
  integerSeats,
  prepareEvent,
  type FieldErrors,
  type FormField,
} from './event-form'

const titles = {
  create: 'Create event',
  edit: 'Edit event',
  seats: 'Add seats',
  delete: 'Delete event?',
}
const buttons = {
  create: 'Create event',
  edit: 'Save changes',
  seats: 'Add seats',
  delete: 'Delete event',
}
const fallback = {
  create: 'Could not save the event.',
  edit: 'Could not save the event.',
  seats: 'Could not add seats.',
  delete: 'Could not delete the event.',
}

export function AdminEventDialog({
  action,
  onClose,
  onSuccess,
}: {
  action: EventAction
  onClose: () => void
  onSuccess: () => void
}) {
  const kind = action.kind
  const event = 'event' in action ? action.event : undefined
  const editingDetails = kind === 'create' || kind === 'edit'
  const [values, setValues] = useState(() => initialEventForm(event))
  const [seatCount, setSeatCount] = useState('')
  const [errors, setErrors] = useState<FieldErrors>({})
  const [message, setMessage] = useState<string>()
  const [pending, setPending] = useState(false)
  const request = useRef<AbortController | null>(null)

  useEffect(() => () => request.current?.abort(), [])

  function update(field: FormField, value: string) {
    if (field === 'seats') setSeatCount(value)
    else setValues((current) => ({ ...current, [field]: value }))
    setErrors((current) => ({ ...current, [field]: undefined }))
    setMessage(undefined)
  }

  async function submit(submission: FormEvent<HTMLFormElement>) {
    submission.preventDefault()
    if (request.current) return
    setMessage(undefined)
    setErrors({})

    const eventUrl = event ? `/api/events/${event.id}` : '/api/events'
    let config: AxiosRequestConfig
    if (editingDetails) {
      const { errors, payload } = prepareEvent(values, event)
      if (!payload) {
        setErrors(errors)
        return
      }
      config = {
        method: kind === 'create' ? 'post' : 'put',
        url: eventUrl,
        data: payload,
      }
    } else if (kind === 'seats') {
      const seats = integerSeats(seatCount, 1)
      if (seats === null) {
        setErrors({
          seats: 'Enter a positive whole number up to 2,147,483,647.',
        })
        return
      }
      config = { method: 'post', url: `${eventUrl}/add-seats`, data: { seats } }
    } else {
      config = { method: 'delete', url: eventUrl }
    }

    const controller = new AbortController()
    request.current = controller
    setPending(true)
    try {
      await apiClient.request({ ...config, signal: controller.signal })
      if (!controller.signal.aborted) onSuccess()
    } catch (failure) {
      if (controller.signal.aborted) return
      if (isAxiosError<ApiErrorResponse>(failure)) {
        const { status, data } = failure.response ?? {}
        const detail = data?.detail
        if (status === 422 && Array.isArray(detail)) {
          const known: FieldErrors = {}
          for (const issue of detail) {
            const field = issue.loc.at(-1)
            if (
              typeof field === 'string' &&
              ((editingDetails && Object.hasOwn(values, field)) ||
                (kind === 'seats' && field === 'seats'))
            ) {
              known[field as FormField] = issue.msg
            }
          }
          if (Object.keys(known).length) {
            setErrors(known)
            return
          }
        }
        if (status === 409 && editingDetails && typeof detail === 'string') {
          setErrors({ event_code: detail })
          return
        }
        if (status === 403 || status === 404 || status === 409) {
          setMessage(
            typeof detail === 'string'
              ? detail
              : status === 403
                ? 'Administrator access required.'
                : fallback[kind],
          )
          return
        }
      }
      setMessage(fallback[kind])
    } finally {
      request.current = null
      if (!controller.signal.aborted) setPending(false)
    }
  }

  return (
    <Dialog open title={titles[kind]} dismissible={!pending} onClose={onClose}>
      <form className="grid gap-4" noValidate onSubmit={submit}>
        {message && <ErrorState message={message} />}
        {editingDetails && (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              {eventTextFields.map(([field, label]) => (
                <FormInput
                  key={field}
                  name={field}
                  label={label}
                  value={values[field]}
                  error={errors[field]}
                  disabled={pending}
                  required
                  onChange={(input) => update(field, input.target.value)}
                />
              ))}
            </div>
            <FormInput
              label="Event date and time"
              name="event_datetime"
              type="datetime-local"
              className="min-w-0"
              value={values.event_datetime}
              error={errors.event_datetime}
              hint={`Local timezone: ${Intl.DateTimeFormat().resolvedOptions().timeZone}.`}
              disabled={pending}
              required
              onChange={(input) => update('event_datetime', input.target.value)}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <FormInput
                label="Ticket price"
                name="ticket_price"
                inputMode="decimal"
                value={values.ticket_price}
                error={errors.ticket_price}
                disabled={pending}
                required
                onChange={(input) => update('ticket_price', input.target.value)}
              />
              {kind === 'create' && (
                <FormInput
                  label="Available seats"
                  name="seats_available"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1}
                  value={values.seats_available}
                  error={errors.seats_available}
                  disabled={pending}
                  required
                  onChange={(input) =>
                    update('seats_available', input.target.value)
                  }
                />
              )}
            </div>
            {kind === 'edit' && (
              <p className="text-sm text-muted">
                Use Add seats to increase inventory.
              </p>
            )}
          </>
        )}
        {action.kind === 'seats' && (
          <>
            <p className="text-sm text-muted wrap-anywhere">
              <strong className="text-ink">{action.event.name}</strong>
              {' · '}
              <span>{seatLabel(action.event.seats_available)}</span>
            </p>
            <FormInput
              label="Seats to add"
              name="seats"
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              value={seatCount}
              error={errors.seats}
              disabled={pending}
              required
              onChange={(input) => update('seats', input.target.value)}
            />
          </>
        )}
        {action.kind === 'delete' && (
          <p className="text-sm leading-relaxed text-muted wrap-anywhere">
            Delete <strong className="text-ink">{action.event.name}</strong>{' '}
            from upcoming events? Events with booking history will be kept.
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
          <Button variant="secondary" disabled={pending} onClick={onClose}>
            {kind === 'delete' ? 'Keep event' : 'Close'}
          </Button>
          <Button
            type="submit"
            variant={kind === 'delete' ? 'danger' : 'primary'}
            loading={pending}
          >
            {buttons[kind]}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
