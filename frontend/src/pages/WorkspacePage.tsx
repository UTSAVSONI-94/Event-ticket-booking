import { LayoutDashboard } from 'lucide-react'
import { Link } from 'react-router-dom'
import { EmptyState } from '../components/Feedback'

export function WorkspacePage() {
  return (
    <section className="pt-10 sm:pt-14" aria-labelledby="workspace-title">
      <h1 id="workspace-title" className="page-title mb-5">
        Manage events
      </h1>
      <EmptyState
        icon={<LayoutDashboard size={21} />}
        title="Event management preview"
        description="Event controls will appear here when event management is connected."
        action={
          <Link to="/" className="button button--secondary">
            Back to discovery
          </Link>
        }
      />
    </section>
  )
}
