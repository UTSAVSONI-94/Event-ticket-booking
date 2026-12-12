import { CalendarDays, MapPin, Ticket } from 'lucide-react'
import { useId } from 'react'
import type { EventView } from '../api/types'
import { Button } from '../components/Button'
import {
  categoryTreatment,
  formatEventTime,
  formatTotal,
  seatLabel,
} from './presentation'

export function EventCard({
  event,
  now,
  onBook,
}: {
  event: EventView
  now: number
  onBook: (event: EventView) => void
}) {
  const titleId = useId()
  const { Icon, tone } = categoryTreatment(event.category)
  const started = Date.parse(event.event_datetime) <= now
  const soldOut = event.seats_available <= 0

  return (
    <article aria-labelledby={titleId} className="event-card">
      <div
        className={`flex items-center justify-between gap-3 px-4 py-3.5 sm:px-5 ${tone}`}
      >
        <div className="flex min-w-0 items-center gap-2 font-semibold">
          <Icon size={18} className="shrink-0" aria-hidden="true" />
          <span className="min-w-0 wrap-anywhere text-sm">
            {event.category}
          </span>
        </div>
        <span className="min-w-0 text-right text-xs font-semibold wrap-anywhere">
          {event.event_code}
        </span>
      </div>
      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <h3
          id={titleId}
          className="mb-3 text-xl font-extrabold tracking-tight wrap-anywhere"
        >
          {event.name}
        </h3>
        <div className="grid gap-2 text-sm text-muted">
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
        <div className="mt-auto pt-4">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-2 border-t border-line pt-4">
            <div>
              <p className="text-xs font-semibold text-muted">Per ticket</p>
              <p className="mt-0.5 text-lg font-bold tabular-nums">
                {formatTotal(event.ticket_price)}
              </p>
            </div>
            <p
              className={`text-sm font-semibold ${started || soldOut ? 'text-muted' : 'text-emerald-800'}`}
            >
              {started
                ? 'Event started'
                : soldOut
                  ? 'Sold out'
                  : seatLabel(event.seats_available)}
            </p>
          </div>
          <Button
            className="w-full"
            aria-label={`Book ${event.name}`}
            disabled={started || soldOut}
            onClick={() => onBook(event)}
          >
            <Ticket size={17} aria-hidden="true" /> Book
          </Button>
        </div>
      </div>
    </article>
  )
}
