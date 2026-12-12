import { Outlet } from 'react-router-dom'
import { Navbar } from './Navbar'

export function PageLayout() {
  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>
      <Navbar />
      <main id="main-content" tabIndex={-1} className="page-width flex-1">
        <Outlet />
      </main>
      <footer className="mt-14 border-t border-line bg-white">
        <div className="page-width py-5 text-sm font-semibold text-muted">
          Evently
        </div>
      </footer>
    </div>
  )
}
