import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { apiClient } from '../api/client'
import type { AccessToken } from '../api/types'
import { useAuth } from '../auth/context'
import { Button } from '../components/Button'
import { ErrorState } from '../components/Feedback'
import { FormInput } from '../components/FormInput'
import {
  accountError,
  validateAccount,
  type AccountFields,
  type FieldErrors,
} from './account-validation'

export function AccountPage({ mode }: { mode: 'login' | 'register' }) {
  const registering = mode === 'register'
  const title = registering ? 'Create an account' : 'Sign in'
  const { signIn } = useAuth()
  const navigate = useNavigate()
  const { state } = useLocation()
  const request = useRef<AbortController | null>(null)
  const [fields, setFields] = useState<AccountFields>({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
  })
  const [errors, setErrors] = useState<FieldErrors>({})
  const [message, setMessage] = useState<string>()
  const [pending, setPending] = useState(false)

  useEffect(() => () => request.current?.abort(), [])

  function update(field: keyof AccountFields, value: string) {
    setFields((current) => ({ ...current, [field]: value }))
    setErrors((current) => ({ ...current, [field]: undefined }))
    setMessage(undefined)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (request.current) return
    const fieldErrors = validateAccount(fields, registering)
    setErrors(fieldErrors)
    setMessage(undefined)
    if (Object.keys(fieldErrors).length) return

    const controller = new AbortController()
    request.current = controller
    setPending(true)
    const credentials = {
      email: fields.email.trim(),
      password: fields.password,
    }
    const options = { signal: controller.signal }

    try {
      if (registering) {
        await apiClient.post(
          '/api/auth/register',
          { ...credentials, name: fields.name.trim() },
          options,
        )
        if (!controller.signal.aborted)
          navigate('/login', {
            replace: true,
            state: { registrationComplete: true },
          })
      } else {
        const { data } = await apiClient.post<AccessToken>(
          '/api/auth/login',
          credentials,
          options,
        )
        if (!controller.signal.aborted) {
          signIn(data)
          navigate('/', { replace: true })
        }
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        const failure = accountError(error, registering)
        setErrors(failure.fields ?? {})
        setMessage(failure.message)
      }
    } finally {
      request.current = null
      if (!controller.signal.aborted) setPending(false)
    }
  }

  return (
    <section className="account-card" aria-labelledby="account-title">
      <h1 id="account-title" className="page-title">
        {title}
      </h1>
      {!registering && state?.registrationComplete === true && (
        <p
          className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900"
          role="status"
        >
          Account created. Sign in to find your next event.
        </p>
      )}

      <form
        className="mt-7 grid gap-4"
        onSubmit={submit}
        noValidate
        aria-labelledby="account-title"
      >
        {message && <ErrorState message={message} />}
        {registering && (
          <FormInput
            label="Name"
            name="name"
            autoComplete="name"
            required
            value={fields.name}
            onChange={(event) => update('name', event.target.value)}
            error={errors.name}
          />
        )}
        <FormInput
          label="Email address"
          name="email"
          type="email"
          autoComplete="email"
          required
          value={fields.email}
          onChange={(event) => update('email', event.target.value)}
          error={errors.email}
        />
        <FormInput
          label="Password"
          name="password"
          type="password"
          required
          autoComplete={registering ? 'new-password' : 'current-password'}
          value={fields.password}
          onChange={(event) => update('password', event.target.value)}
          hint={
            registering && !errors.password
              ? 'Use 12 to 128 characters.'
              : undefined
          }
          error={errors.password}
        />
        {registering && (
          <FormInput
            label="Confirm password"
            name="confirmPassword"
            type="password"
            autoComplete="new-password"
            required
            value={fields.confirmPassword}
            onChange={(event) => update('confirmPassword', event.target.value)}
            error={errors.confirmPassword}
          />
        )}
        <Button type="submit" className="mt-2" loading={pending}>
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
