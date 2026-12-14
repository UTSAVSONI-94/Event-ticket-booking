import { CircleCheck, Ticket } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { apiClient } from '../api/client'
import type { BookingHistoryView } from '../api/types'
import { BookingCard } from '../bookings/BookingCard'
import { CancellationDialog } from '../bookings/CancellationDialog'
import { EmptyState, ErrorState, LoadingState } from '../components/Feedback'
import { useEventClock } from '../events/useEventCatalogue'

interface HistoryResult {
  version: number
  bookings: BookingHistoryView[]
  failed: boolean
}

const emptyHistory: BookingHistoryView[] = []

function isCancellable(booking: BookingHistoryView, now: number) {
  return (
    booking.status === 'confirmed' &&
    Date.parse(booking.event.event_datetime) > now
  )
}

export function MyBookingsPage() {
  const [history, setHistory] = useState<HistoryResult>()
  const [version, setVersion] = useState(0)
  const [selection, setSelection] = useState<BookingHistoryView>()
  const [completed, setCompleted] = useState<number>()
  const confirmation = useRef<HTMLParagraphElement>(null)

  const loading = history?.version !== version
  const failed = history?.version === version && history.failed
  const bookings = history?.bookings ?? emptyHistory
  const events = useMemo(() => bookings.map(({ event }) => event), [bookings])
  const now = useEventClock(events)
  const selectedBooking = bookings.find(({ id }) => id === selection?.id)

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    void apiClient
      .get<BookingHistoryView[]>('/api/bookings/me', { signal })
      .then(
        ({ data }) => {
          if (!signal.aborted)
            setHistory({ version, bookings: data, failed: false })
        },
        () => {
          if (!signal.aborted)
            setHistory((previous) => ({
              version,
              bookings: previous?.bookings ?? emptyHistory,
              failed: true,
            }))
        },
      )
    return () => controller.abort()
  }, [version])

  useEffect(() => {
    // The original dialog trigger is removed when the booking is cancelled.
    if (completed !== undefined) confirmation.current?.focus()
  }, [completed])

  function reload() {
    setVersion((current) => current + 1)
  }

  function onCancelled(updated: BookingHistoryView) {
    setHistory(
      (current) =>
        current && {
          ...current,
          bookings: current.bookings.map((booking) =>
            booking.id === updated.id ? updated : booking,
          ),
        },
    )
    setCompleted(updated.id)
    setSelection(undefined)
  }

  return (
    <section
      className="mx-auto max-w-4xl pt-10 sm:pt-14"
      aria-labelledby="booking-history-title"
    >
      <h1 id="booking-history-title" className="page-title mb-5">
        My bookings
      </h1>
      {completed !== undefined && (
        <p
          ref={confirmation}
          tabIndex={-1}
          role="status"
          className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-semibold text-emerald-900"
        >
          <CircleCheck size={18} className="shrink-0" aria-hidden="true" />
          Booking #{completed} cancelled.
        </p>
      )}
      {loading && (
        <div className="mb-4">
          <LoadingState message="Loading bookings…" />
        </div>
      )}
      {failed && (
        <div className="mb-4">
          <ErrorState
            message="Could not load your bookings."
            onRetry={reload}
          />
        </div>
      )}
      {!loading && !failed && bookings.length === 0 && (
        <EmptyState
          title="No bookings yet"
          description="Your confirmed and cancelled bookings will appear here."
          icon={<Ticket size={21} />}
          action={
            <Link to="/" className="button button--primary">
              Explore events
            </Link>
          }
        />
      )}
      {bookings.length > 0 && (
        <ul className="grid gap-4" aria-busy={loading}>
          {bookings.map((booking) => (
            <li key={booking.id} className="min-w-0">
              <BookingCard
                booking={booking}
                canCancel={!loading && !failed && isCancellable(booking, now)}
                onCancel={() => {
                  setCompleted(undefined)
                  setSelection(booking)
                }}
              />
            </li>
          ))}
        </ul>
      )}
      {selection && (
        <CancellationDialog
          key={selection.id}
          booking={selectedBooking ?? selection}
          canCancel={Boolean(
            selectedBooking && !failed && isCancellable(selectedBooking, now),
          )}
          refreshing={loading}
          onClose={() => setSelection(undefined)}
          onRefresh={reload}
          onCancelled={onCancelled}
        />
      )}
    </section>
  )
}
