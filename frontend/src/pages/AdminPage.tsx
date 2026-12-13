import { CalendarDays, CircleCheck, Plus } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { AdminEventDialog } from '../admin/AdminEventDialog'
import { AdminEventTable, type EventAction } from '../admin/AdminEventTable'
import { Button } from '../components/Button'
import { EmptyState, ErrorState, LoadingState } from '../components/Feedback'
import { useEventCatalogue } from '../events/useEventCatalogue'

const successMessages = {
  create: 'Event created.',
  edit: 'Event updated.',
  seats: 'Seats added.',
  delete: 'Event deleted.',
}

export function AdminPage() {
  const catalogue = useEventCatalogue()
  const [action, setAction] = useState<EventAction>()
  const [message, setMessage] = useState<string>()
  const messageRef = useRef<HTMLParagraphElement>(null)

  useEffect(() => {
    if (message) messageRef.current?.focus()
  }, [message])

  function open(next: EventAction) {
    setMessage(undefined)
    setAction(next)
  }

  return (
    <section className="pt-9 sm:pt-12" aria-labelledby="admin-title">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <h1 id="admin-title" className="page-title">
          Manage events
        </h1>
        <Button onClick={() => open({ kind: 'create' })}>
          <Plus size={17} aria-hidden="true" /> Create event
        </Button>
      </div>

      {message && (
        <p
          ref={messageRef}
          role="status"
          tabIndex={-1}
          className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-semibold text-emerald-900"
        >
          <CircleCheck size={18} className="shrink-0" aria-hidden="true" />
          {message}
        </p>
      )}

      <section aria-labelledby="admin-upcoming-title">
        <h2 id="admin-upcoming-title" className="section-title mb-3">
          Upcoming events
        </h2>
        {catalogue.loading && (
          <div className="mb-4">
            <LoadingState message="Loading events…" />
          </div>
        )}
        {catalogue.failed && (
          <ErrorState
            message="Could not load events."
            onRetry={catalogue.reload}
          />
        )}
        {!catalogue.loading &&
          !catalogue.failed &&
          catalogue.events.length === 0 && (
            <EmptyState
              icon={<CalendarDays size={21} />}
              title="No upcoming events"
              description="Create an event to make it available on the discovery page."
            />
          )}
        {catalogue.events.length > 0 && (
          <AdminEventTable
            events={catalogue.events}
            busy={catalogue.loading}
            onAction={open}
          />
        )}
      </section>

      {action && (
        <AdminEventDialog
          action={action}
          onClose={() => setAction(undefined)}
          onSuccess={() => {
            setMessage(successMessages[action.kind])
            setAction(undefined)
            catalogue.reload()
          }}
        />
      )}
    </section>
  )
}
