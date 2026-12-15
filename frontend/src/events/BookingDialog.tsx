import { isAxiosError } from 'axios'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { apiClient } from '../api/client'
import type { ApiErrorResponse, BookingView, EventView } from '../api/types'
import { Button } from '../components/Button'
import { Dialog } from '../components/Dialog'
import { ErrorState } from '../components/Feedback'
import { FormInput } from '../components/FormInput'
import { formatEventTime, formatTotal, seatLabel } from './presentation'

const MAX_TICKETS_PER_BOOKING = 5

interface BookingDialogProps {
  event: EventView
  now: number
  refreshing: boolean
  missing: boolean
  onClose: () => void
  onRefresh: () => void
  onBooked: (booking: BookingView) => void
}

export function BookingDialog({
  event,
  now,
  refreshing,
  missing,
  onClose,
  onRefresh,
  onBooked,
}: BookingDialogProps) {
  const [quantity, setQuantity] = useState('1')
  const [error, setError] = useState<string>()
  const [pending, setPending] = useState(false)
  const request = useRef<AbortController | null>(null)

  useEffect(() => () => request.current?.abort(), [])

  const startsAt = Date.parse(event.event_datetime)
  const unavailable = missing || startsAt <= now || event.seats_available <= 0
  const tickets = /^\d+$/.test(quantity) ? Number(quantity) : 0
  const quantityError = unavailable
    ? undefined
    : !Number.isSafeInteger(tickets) || tickets <= 0
      ? 'Enter a positive whole number.'
      : tickets > MAX_TICKETS_PER_BOOKING
        ? `Book no more than ${MAX_TICKETS_PER_BOOKING} tickets at a time.`
        : tickets > event.seats_available
          ? `Only ${seatLabel(event.seats_available)}.`
          : undefined

  async function book(submit: FormEvent<HTMLFormElement>) {
    submit.preventDefault()
    if (request.current || unavailable || refreshing || quantityError) return
    if (startsAt <= Date.now()) {
      setError('Event has already started.')
      return
    }

    const controller = new AbortController()
    request.current = controller
    setPending(true)
    setError(undefined)
    try {
      const { data } = await apiClient.post<BookingView>(
        `/api/events/${event.id}/book`,
        { tickets },
        { signal: controller.signal },
      )
      if (!controller.signal.aborted) onBooked(data)
    } catch (failure) {
      if (controller.signal.aborted) return
      if (isAxiosError<ApiErrorResponse>(failure)) {
        const { status, data } = failure.response ?? {}
        if (status === 409 || status === 404) {
          setError(
            typeof data?.detail === 'string'
              ? data.detail
              : 'This event is no longer available to book.',
          )
          onRefresh()
          return
        }
      }
      setError(
        'Could not confirm your booking. Refresh the event before trying again.',
      )
    } finally {
      request.current = null
      if (!controller.signal.aborted) setPending(false)
    }
  }

  return (
    <Dialog
      open
      title={`Book ${event.name}`}
      dismissible={!pending}
      onClose={onClose}
    >
      <div className="space-y-2 text-sm text-muted">
        <p className="font-semibold text-ink">{event.venue}</p>
        <p>
          <time dateTime={event.event_datetime}>
            {formatEventTime(event.event_datetime)}
          </time>
        </p>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-canvas p-4">
        <div>
          <dt className="text-xs font-semibold text-muted">Per ticket</dt>
          <dd className="mt-1 font-bold tabular-nums">
            {formatTotal(event.ticket_price)}
          </dd>
        </div>
        <div>
          <dt className="text-xs font-semibold text-muted">Availability</dt>
          <dd className="mt-1 font-semibold">
            {missing || startsAt <= now
              ? 'Unavailable'
              : seatLabel(event.seats_available)}
          </dd>
        </div>
      </dl>
      <form noValidate onSubmit={book} className="mt-4 grid gap-4">
        {error && <ErrorState message={error} />}
        {refreshing && (
          <p role="status" className="text-sm text-muted">
            Checking current inventory…
          </p>
        )}
        <FormInput
          label="Ticket quantity"
          name="tickets"
          type="number"
          inputMode="numeric"
          min={1}
          max={Math.min(event.seats_available, MAX_TICKETS_PER_BOOKING)}
          hint={`Maximum ${MAX_TICKETS_PER_BOOKING} tickets per booking.`}
          step={1}
          required
          value={quantity}
          disabled={unavailable || pending}
          error={quantityError}
          onChange={(change) => setQuantity(change.target.value)}
        />
        <div className="flex items-center justify-between gap-3 border-t border-line pt-4">
          <div>
            <p className="text-sm font-semibold text-muted">Estimated total</p>
            <p className="text-xl font-extrabold tabular-nums">
              {quantityError || unavailable
                ? '—'
                : formatTotal(event.ticket_price, tickets)}
            </p>
          </div>
          <Button
            type="submit"
            loading={pending}
            disabled={unavailable || refreshing || Boolean(quantityError)}
          >
            Confirm booking
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
