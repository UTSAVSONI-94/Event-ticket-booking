import { Link, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './auth/AuthProvider'
import {
  AdminOnly,
  GuestOnly,
  SessionReady,
  SignedInOnly,
} from './auth/RouteGuards'
import { PageLayout } from './components/PageLayout'
import { AccountPage } from './pages/AccountPage'
import { DiscoverPage } from './pages/DiscoverPage'
import { WorkspacePage } from './pages/WorkspacePage'

export function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route element={<PageLayout />}>
          <Route element={<SessionReady />}>
            <Route element={<GuestOnly />}>
              <Route
                path="login"
                element={<AccountPage key="login" mode="login" />}
              />
              <Route
                path="register"
                element={<AccountPage key="register" mode="register" />}
              />
            </Route>
            <Route element={<SignedInOnly />}>
              <Route index element={<DiscoverPage />} />
              <Route
                path="my-bookings"
                element={<WorkspacePage area="bookings" />}
              />
              <Route element={<AdminOnly />}>
                <Route path="admin" element={<WorkspacePage area="admin" />} />
              </Route>
            </Route>
          </Route>
          <Route
            path="*"
            element={
              <section className="pt-14">
                <h1 className="page-title mb-4">Page not found</h1>
                <Link to="/" className="button button--primary">
                  Back to discovery
                </Link>
              </section>
            }
          />
        </Route>
      </Routes>
    </AuthProvider>
  )
}
