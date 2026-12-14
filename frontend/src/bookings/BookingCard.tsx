import { CalendarDays, MapPin } from 'lucide-react'
import { useId } from 'react'
import type { BookingHistoryView } from '../api/types'
import { Button } from '../components/Button'
import { StatusBadge } from '../components/StatusBadge'
import { formatEventTime } from '../events/presentation'

interface BookingCardProps {
  booking: BookingHistoryView
  canCancel: boolean
  onCancel: () => void
}

export function BookingCard({
  booking,
  canCancel,
  onCancel,
}: BookingCardProps) {
  const titleId = useId()
  const event = booking.event

  return (
    <article
      aria-labelledby={titleId}
      className="rounded-2xl border border-line bg-white p-4 shadow-[0_3px_12px_#15183208] sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-muted">
          Booking #{booking.id}
        </p>
        <StatusBadge status={booking.status} />
      </div>
      <h2
        id={titleId}
        className="mt-3 text-xl font-extrabold tracking-tight wrap-anywhere"
      >
        {event.name}
      </h2>
      <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted">
        <p className="flex items-start gap-2">
          <MapPin size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span className="wrap-anywhere">{event.venue}</span>
        </p>
        <p className="flex items-start gap-2">
          <CalendarDays
            size={16}
            className="mt-0.5 shrink-0"
            aria-hidden="true"
          />
          <time dateTime={event.event_datetime}>
            {formatEventTime(event.event_datetime)}
          </time>
        </p>
      </div>
      <div className="mt-4 flex flex-wrap items-end justify-between gap-4 border-t border-line pt-4">
        <dl className="grid flex-1 grid-cols-2 gap-3 sm:grid-cols-[0.75fr_0.75fr_1.5fr] sm:gap-5">
          <div>
            <dt className="text-xs font-semibold text-muted">Tickets</dt>
            <dd className="mt-1 text-sm font-bold">
              {booking.tickets} {booking.tickets === 1 ? 'ticket' : 'tickets'}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold text-muted">Total price</dt>
            <dd className="mt-1 text-sm font-bold tabular-nums">
              {booking.total_price}
            </dd>
          </div>
          <div className="col-span-2 min-w-0 sm:col-span-1">
            <dt className="text-xs font-semibold text-muted">Booked on</dt>
            <dd className="mt-1 text-sm font-medium">
              <time dateTime={booking.booked_at}>
                {formatEventTime(booking.booked_at)}
              </time>
            </dd>
          </div>
        </dl>
        {canCancel && (
          <Button
            variant="secondary"
            aria-label={`Cancel booking for ${event.name}`}
            onClick={onCancel}
          >
            Cancel booking
          </Button>
        )}
      </div>
    </article>
  )
}
