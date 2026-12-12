import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { EmptyState, ErrorState, LoadingState } from './Feedback'
import { StatusBadge } from './StatusBadge'

test('loading copy is in a live status region', () => {
  render(<LoadingState message="Loading events…" />)
  expect(screen.getByRole('status')).toHaveTextContent('Loading events…')
})

test('errors announce their message and can offer a retry', async () => {
  const retry = vi.fn()
  render(<ErrorState message="Events could not be loaded." onRetry={retry} />)
  expect(screen.getByRole('alert')).toHaveTextContent(
    'Events could not be loaded.',
  )
  await userEvent
    .setup()
    .click(screen.getByRole('button', { name: 'Try again' }))
  expect(retry).toHaveBeenCalledOnce()
})

test('empty states explain the result and support a next action', () => {
  render(
    <EmptyState
      title="No events found"
      description="Try a different date."
      action={<a href="/">View all events</a>}
    />,
  )
  expect(screen.getByRole('heading', { name: 'No events found' })).toBeVisible()
  expect(screen.getByText('Try a different date.')).toBeVisible()
  expect(screen.getByRole('link', { name: 'View all events' })).toHaveAttribute(
    'href',
    '/',
  )
})

test('booking statuses use visible text as well as color', () => {
  render(
    <>
      <StatusBadge status="confirmed" />
      <StatusBadge status="cancelled" />
    </>,
  )
  expect(screen.getByText('Confirmed')).toBeVisible()
  expect(screen.getByText('Cancelled')).toBeVisible()
})
