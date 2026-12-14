import { ArrowRight, CircleCheck } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { BookingView, EventView } from '../api/types'
import concert from '../assets/open-air-concert.jpg'
import { EmptyState, ErrorState } from '../components/Feedback'
import { BookingDialog } from '../events/BookingDialog'
import { EventCard } from '../events/EventCard'
import { EventFilters } from '../events/EventFilters'
import { formatTotal } from '../events/presentation'
import { useEventCatalogue, useEventClock } from '../events/useEventCatalogue'

function CatalogueSkeleton() {
  return (
    <div role="status" aria-label="Loading events" className="catalogue-grid">
      {[0, 1, 2].map((slot) => (
        <div
          key={slot}
          aria-hidden="true"
          className="event-card min-h-57 animate-pulse motion-reduce:animate-none"
        >
          <div className="h-12 bg-primary-soft" />
          <div className="grid gap-4 p-5">
            <div className="h-5 w-2/3 rounded bg-slate-200" />
            <div className="h-3 w-1/2 rounded bg-slate-100" />
            <div className="h-3 w-3/4 rounded bg-slate-100" />
            <div className="mt-4 h-8 rounded bg-slate-100" />
          </div>
        </div>
      ))}
    </div>
  )
}

export function DiscoverPage() {
  const catalogue = useEventCatalogue()
  const now = useEventClock(catalogue.events)
  const [selection, setSelection] = useState<EventView>()
  const [confirmation, setConfirmation] = useState<{
    booking: BookingView
    eventName: string
  }>()
  const confirmationRef = useRef<HTMLParagraphElement>(null)

  useEffect(() => {
    if (confirmation) confirmationRef.current?.focus()
  }, [confirmation])

  const currentSelection = catalogue.events.find(
    (event) => event.id === selection?.id,
  )

  function selectEvent(event: EventView) {
    if (
      Date.parse(event.event_datetime) <= Date.now() ||
      event.seats_available <= 0
    )
      return
    setConfirmation(undefined)
    setSelection(event)
  }

  const noEvents =
    !catalogue.loading && !catalogue.failed && catalogue.events.length === 0

  return (
    <>
      <section className="hero" aria-labelledby="discovery-title">
        <div className="hero-copy">
          <h1 id="discovery-title">
            Find your <span>next event</span>
          </h1>
          <p>
            From live music to big games, discover experiences worth making time
            for.
          </p>
          <a
            className="button button--primary hero-action"
            href="#event-filters"
          >
            Explore events <ArrowRight size={17} aria-hidden="true" />
          </a>
        </div>
        <div className="hero-media">
          <img
            className="hero-image"
            src={concert}
            alt="Audience at an open-air concert at dusk"
            width={1200}
            height={800}
            fetchPriority="high"
          />
        </div>
      </section>

      <div className="mt-7 scroll-mt-5 sm:mt-8" id="event-filters">
        <EventFilters onApply={catalogue.applyFilters} />
      </div>

      <section
        className="mt-8 scroll-mt-5 sm:mt-10"
        id="upcoming-events"
        aria-labelledby="upcoming-title"
      >
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="upcoming-title" className="section-title">
            Upcoming events
          </h2>
          {!catalogue.loading && !catalogue.failed && (
            <p className="text-sm text-muted">
              {catalogue.events.length}{' '}
              {catalogue.events.length === 1 ? 'event' : 'events'}
            </p>
          )}
        </div>

        {confirmation && (
          <p
            ref={confirmationRef}
            role="status"
            tabIndex={-1}
            className="mb-4 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900"
          >
            <CircleCheck size={18} className="shrink-0" aria-hidden="true" />
            <span>
              Booking confirmed for {confirmation.eventName}.{' '}
              {confirmation.booking.tickets}{' '}
              {confirmation.booking.tickets === 1 ? 'ticket' : 'tickets'}, total{' '}
              {formatTotal(confirmation.booking.total_price)}.
            </span>
          </p>
        )}

        {catalogue.loading &&
          (catalogue.events.length ? (
            <p role="status" className="mb-3 text-sm text-muted">
              Refreshing events…
            </p>
          ) : (
            <CatalogueSkeleton />
          ))}
        {catalogue.failed && (
          <ErrorState
            message="Could not load events."
            onRetry={catalogue.reload}
          />
        )}
        {noEvents && (
          <EmptyState
            title={
              catalogue.filtering
                ? 'No events match your filters'
                : 'No upcoming events'
            }
            description={
              catalogue.filtering
                ? 'Try changing your search or clearing the filters.'
                : 'Check back for new events.'
            }
          />
        )}
        {catalogue.events.length > 0 && (
          <ul className="catalogue-grid" aria-busy={catalogue.loading}>
            {catalogue.events.map((event) => (
              <li key={event.id} className="min-w-0">
                <EventCard event={event} now={now} onBook={selectEvent} />
              </li>
            ))}
          </ul>
        )}
      </section>

      {selection && (
        <BookingDialog
          key={selection.id}
          event={currentSelection ?? selection}
          now={now}
          refreshing={catalogue.loading}
          missing={!catalogue.loading && !catalogue.failed && !currentSelection}
          onClose={() => setSelection(undefined)}
          onRefresh={catalogue.reload}
          onBooked={(booking) => {
            setConfirmation({ booking, eventName: selection.name })
            setSelection(undefined)
            catalogue.reload()
          }}
        />
      )}
    </>
  )
}
