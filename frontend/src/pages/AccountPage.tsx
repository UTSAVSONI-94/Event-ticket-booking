import { Link } from 'react-router-dom'
import { Button } from '../components/Button'
import { FormInput } from '../components/FormInput'

export function AccountPage({ mode }: { mode: 'login' | 'register' }) {
  const registering = mode === 'register'
  const title = registering ? 'Create an account' : 'Sign in'

  return (
    <section className="account-card" aria-labelledby="account-title">
      <h1 id="account-title" className="page-title">
        {title}
      </h1>
      <p className="mt-2 text-sm text-muted">
        Account access is not connected in this preview.
      </p>

      <form
        className="mt-7 grid gap-4"
        onSubmit={(event) => event.preventDefault()}
        aria-labelledby="account-title"
      >
        {registering && (
          <FormInput
            label="Name"
            name="name"
            autoComplete="name"
            required
            maxLength={200}
          />
        )}
        <FormInput
          label="Email address"
          name="email"
          type="email"
          autoComplete="email"
          required
        />
        <FormInput
          label="Password"
          name="password"
          type="password"
          autoComplete={registering ? 'new-password' : 'current-password'}
          minLength={registering ? 12 : undefined}
          maxLength={128}
          hint={registering ? 'Use at least 12 characters.' : undefined}
          required
        />
        <Button type="submit" className="mt-2" disabled>
          {title}
        </Button>
      </form>

      <p className="mt-6 border-t border-line pt-5 text-sm text-muted">
        {registering ? 'Already have an account? ' : 'New to Evently? '}
        <Link to={registering ? '/login' : '/register'} className="text-link">
          {registering ? 'Sign in' : 'Create an account'}
        </Link>
      </p>
    </section>
  )
}
