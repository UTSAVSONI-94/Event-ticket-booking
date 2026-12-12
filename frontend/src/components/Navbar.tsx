import { Ticket } from 'lucide-react'
import { Link, NavLink } from 'react-router-dom'
import { useAuth } from '../auth/context'
import { Button } from './Button'

export function Navbar() {
  const { user, signOut, status } = useAuth()

  return (
    <header className="border-b border-line bg-white">
      <div className="page-width navbar">
        <Link to="/" className="brand" aria-label="Evently home">
          <span className="brand-mark">
            <Ticket size={21} aria-hidden="true" />
          </span>
          <span>Evently</span>
        </Link>

        {user && (
          <>
            <nav className="nav-links" aria-label="Main navigation">
              <NavLink to="/" end className="nav-link">
                Discover
              </NavLink>
              <NavLink to="/my-bookings" className="nav-link">
                My bookings
              </NavLink>
              {user.role === 'admin' && (
                <NavLink to="/admin" className="nav-link">
                  Admin
                </NavLink>
              )}
            </nav>
            <div className="nav-account">
              <Button variant="secondary" onClick={signOut}>
                Sign out
              </Button>
            </div>
          </>
        )}
        {status === 'anonymous' && (
          <nav className="nav-account" aria-label="Main navigation">
            <NavLink to="/login" className="nav-link">
              Sign in
            </NavLink>
            <Link to="/register" className="button button--primary">
              Create account
            </Link>
          </nav>
        )}
      </div>
    </header>
  )
}
