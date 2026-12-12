import { isAxiosError } from 'axios'
import { useEffect, useRef, useState } from 'react'
import { apiClient } from '../api/client'
import type { ApiErrorResponse, BookingHistoryView } from '../api/types'
import { Button } from '../components/Button'
import { Dialog } from '../components/Dialog'
import { ErrorState } from '../components/Feedback'

interface CancellationDialogProps {
  booking: BookingHistoryView
  canCancel: boolean
  refreshing: boolean
  onClose: () => void
  onRefresh: () => void
  onCancelled: (booking: BookingHistoryView) => void
}

export function CancellationDialog({
  booking,
  canCancel,
  refreshing,
  onClose,
  onRefresh,
  onCancelled,
}: CancellationDialogProps) {
  const [error, setError] = useState<string>()
  const [pending, setPending] = useState(false)
  const request = useRef<AbortController | null>(null)

  useEffect(() => () => request.current?.abort(), [])

  async function cancel() {
    if (!canCancel || refreshing || request.current) return
    if (Date.parse(booking.event.event_datetime) <= Date.now()) {
      setError('Event has already started.')
      return
    }

    const controller = new AbortController()
    request.current = controller
    setPending(true)
    setError(undefined)
    try {
      const { data } = await apiClient.post<BookingHistoryView>(
        `/api/bookings/${booking.id}/cancel`,
        undefined,
        { signal: controller.signal },
      )
      if (!controller.signal.aborted) onCancelled(data)
    } catch (failure) {
      if (controller.signal.aborted) return
      if (isAxiosError<ApiErrorResponse>(failure)) {
        const { status, data } = failure.response ?? {}
        if (status === 403 || status === 404 || status === 409) {
          setError(
            typeof data?.detail === 'string'
              ? data.detail
              : 'This booking could not be cancelled.',
          )
          onRefresh()
          return
        }
      }
      setError('Could not cancel your booking. Please try again.')
    } finally {
      request.current = null
      if (!controller.signal.aborted) setPending(false)
    }
  }

  return (
    <Dialog
      open
      title="Cancel booking?"
      dismissible={!pending}
      onClose={onClose}
    >
      <p className="text-sm leading-relaxed text-muted wrap-anywhere">
        Booking #{booking.id} for{' '}
        <strong className="text-ink">{booking.event.name}</strong>. Cancellation
        releases {booking.tickets}{' '}
        {booking.tickets === 1 ? 'ticket' : 'tickets'}.
      </p>
      {error && (
        <div className="mt-4">
          <ErrorState message={error} />
        </div>
      )}
      {refreshing && (
        <p className="mt-3 text-sm text-muted" role="status">
          Checking booking status…
        </p>
      )}
      <div className="mt-5 flex flex-wrap justify-end gap-2 border-t border-line pt-4">
        <Button variant="secondary" disabled={pending} onClick={onClose}>
          Keep booking
        </Button>
        <Button
          loading={pending}
          disabled={!canCancel || refreshing}
          onClick={cancel}
        >
          Confirm cancellation
        </Button>
      </div>
    </Dialog>
  )
}
