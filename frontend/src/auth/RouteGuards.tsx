import { Navigate, Outlet } from 'react-router-dom'
import { Button } from '../components/Button'
import { ErrorState, LoadingState } from '../components/Feedback'
import { useAuth } from './context'

export function SessionReady() {
  const { status, signOut, retryRestore } = useAuth()
  if (status === 'restoring')
    return (
      <div className="pt-8">
        <LoadingState message="Checking your session…" />
      </div>
    )
  if (status === 'unavailable') {
    return (
      <div className="grid justify-items-start gap-4 pt-8">
        <ErrorState
          message="Could not verify your session."
          onRetry={retryRestore}
        />
        <Button variant="secondary" onClick={signOut}>
          Sign out
        </Button>
      </div>
    )
  }
  return <Outlet />
}

export function GuestOnly() {
  const { user } = useAuth()
  return user ? <Navigate to="/" replace /> : <Outlet />
}

export function SignedInOnly() {
  const { user } = useAuth()
  return user ? <Outlet /> : <Navigate to="/login" replace />
}

export function AdminOnly() {
  const { user } = useAuth()
  return user?.role === 'admin' ? <Outlet /> : <Navigate to="/" replace />
}
