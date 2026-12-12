import { LayoutDashboard, Ticket } from 'lucide-react'
import { Link } from 'react-router-dom'
import { EmptyState } from '../components/Feedback'

export function WorkspacePage({ area }: { area: 'bookings' | 'admin' }) {
  const admin = area === 'admin'

  return (
    <section className="pt-10 sm:pt-14" aria-labelledby="workspace-title">
      <h1 id="workspace-title" className="page-title mb-5">
        {admin ? 'Manage events' : 'My bookings'}
      </h1>
      <EmptyState
        icon={admin ? <LayoutDashboard size={21} /> : <Ticket size={21} />}
        title={admin ? 'Event management preview' : 'No bookings to show yet'}
        description={
          admin
            ? 'Event controls will appear when administrator access is connected.'
            : 'Your reservations will appear here when booking history is connected.'
        }
        action={
          <Link to="/" className="button button--secondary">
            Back to discovery
          </Link>
        }
      />
    </section>
  )
}
