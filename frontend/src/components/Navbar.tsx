import { Ticket } from 'lucide-react'
import { Link, NavLink } from 'react-router-dom'

export function Navbar() {
  return (
    <header className="border-b border-line bg-white">
      <div className="page-width navbar">
        <Link to="/" className="brand" aria-label="Evently home">
          <span className="brand-mark">
            <Ticket size={21} aria-hidden="true" />
          </span>
          <span>Evently</span>
        </Link>
        <nav className="nav-links" aria-label="Main navigation">
          <NavLink to="/" end className="nav-link">
            Discover
          </NavLink>
          <NavLink to="/my-bookings" className="nav-link">
            My bookings
          </NavLink>
        </nav>
        <div className="nav-account">
          <NavLink to="/login" className="nav-link">
            Sign in
          </NavLink>
          <Link to="/register" className="button button--primary">
            Create account
          </Link>
        </div>
      </div>
    </header>
  )
}
