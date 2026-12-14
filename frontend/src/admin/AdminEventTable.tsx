import { Pencil, Plus, Trash2 } from 'lucide-react'
import type { ReactNode } from 'react'
import type { EventView } from '../api/types'
import { Button } from '../components/Button'
import { formatEventTime, formatTotal } from '../events/presentation'

export type EventAction =
  | { kind: 'create' }
  | {
      kind: 'edit' | 'delete' | 'seats'
      event: EventView
    }

const headings = [
  'Event',
  'Event code',
  'Venue',
  'Category',
  'Date and time',
  'Ticket price',
  'Available seats',
  'Actions',
]

function Cell({
  label,
  children,
  className = '',
}: {
  label: string
  children: ReactNode
  className?: string
}) {
  return (
    <td role="cell" className={className}>
      <span className="admin-cell-label" aria-hidden="true">
        {label}
      </span>
      {children}
    </td>
  )
}

export function AdminEventTable({
  events,
  busy,
  onAction,
}: {
  events: EventView[]
  busy: boolean
  onAction: (action: EventAction) => void
}) {
  return (
    <table
      className="admin-table"
      role="table"
      aria-labelledby="admin-upcoming-title"
      aria-busy={busy}
    >
      <thead role="rowgroup">
        <tr role="row">
          {headings.map((heading) => (
            <th key={heading} scope="col" role="columnheader">
              {heading}
            </th>
          ))}
        </tr>
      </thead>
      <tbody role="rowgroup">
        {events.map((event) => (
          <tr key={event.id} role="row">
            <td role="cell" className="admin-name">
              {event.name}
            </td>
            <Cell label="Event code">{event.event_code}</Cell>
            <Cell label="Venue">{event.venue}</Cell>
            <Cell label="Category" className="admin-category">
              {event.category}
            </Cell>
            <Cell label="Date and time">
              <time dateTime={event.event_datetime}>
                {formatEventTime(event.event_datetime)}
              </time>
            </Cell>
            <Cell label="Ticket price">
              <span className="tabular-nums">
                {formatTotal(event.ticket_price)}
              </span>
            </Cell>
            <Cell label="Available seats">
              <span className="tabular-nums">{event.seats_available}</span>
            </Cell>
            <td role="cell" className="admin-actions">
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  className="admin-action-button"
                  aria-label={`Edit ${event.name}`}
                  onClick={() => onAction({ kind: 'edit', event })}
                >
                  <Pencil size={15} aria-hidden="true" /> Edit
                </Button>
                <Button
                  variant="secondary"
                  className="admin-action-button"
                  aria-label={`Add seats to ${event.name}`}
                  onClick={() => onAction({ kind: 'seats', event })}
                >
                  <Plus size={15} aria-hidden="true" /> Add seats
                </Button>
                <Button
                  variant="ghost"
                  className="admin-action-button text-danger"
                  aria-label={`Delete ${event.name}`}
                  onClick={() => onAction({ kind: 'delete', event })}
                >
                  <Trash2 size={15} aria-hidden="true" /> Delete
                </Button>
              </div>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
