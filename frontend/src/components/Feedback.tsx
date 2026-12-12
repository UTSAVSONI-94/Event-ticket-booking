import { CalendarDays, CircleAlert, LoaderCircle } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from './Button'

export function LoadingState({ message = 'Loading…' }: { message?: string }) {
  return (
    <div
      role="status"
      className="flex items-center gap-3 rounded-xl border border-line bg-white px-5 py-4 text-sm text-muted"
    >
      <LoaderCircle
        size={19}
        className="spinner text-primary"
        aria-hidden="true"
      />
      {message}
    </div>
  )
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string
  onRetry?: () => void
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-red-200 bg-red-50 p-4">
      <div
        role="alert"
        className="flex items-start gap-2 text-sm font-medium text-danger"
      >
        <CircleAlert size={18} className="shrink-0" aria-hidden="true" />
        <p>{message}</p>
      </div>
      {onRetry && (
        <Button variant="secondary" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  )
}

interface EmptyStateProps {
  title: string
  description: string
  icon?: ReactNode
  action?: ReactNode
}

export function EmptyState({
  title,
  description,
  icon,
  action,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-line bg-white px-6 py-9 text-center">
      <span
        className="mb-3 grid size-11 place-items-center rounded-xl bg-primary-soft text-primary"
        aria-hidden="true"
      >
        {icon ?? <CalendarDays size={21} />}
      </span>
      <h2 className="font-semibold">{title}</h2>
      <p className="mt-1 max-w-md text-sm leading-relaxed text-muted">
        {description}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}
