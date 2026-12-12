import { isAxiosError } from 'axios'
import type { ApiErrorResponse } from '../api/types'

export interface AccountFields {
  name: string
  email: string
  password: string
  confirmPassword: string
}

export type FieldErrors = Partial<Record<keyof AccountFields, string>>

export function validateAccount(
  fields: AccountFields,
  registering: boolean,
): FieldErrors {
  const errors: FieldErrors = {}
  const name = fields.name.trim()
  const email = fields.email.trim()
  const length = Array.from(fields.password).length
  if (registering && (!name || name.includes('\0')))
    errors.name = 'Enter your name.'
  else if (registering && Array.from(name).length > 200)
    errors.name = 'Use at most 200 characters.'
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(email))
    errors.email = 'Enter a valid email address.'
  if (!length) errors.password = 'Enter your password.'
  else if (registering && length < 12)
    errors.password = 'Use at least 12 characters.'
  else if (length > 128) errors.password = 'Use at most 128 characters.'
  if (registering && !fields.confirmPassword)
    errors.confirmPassword = 'Confirm your password.'
  else if (registering && fields.password !== fields.confirmPassword)
    errors.confirmPassword = 'Passwords do not match.'
  return errors
}

export function accountError(
  error: unknown,
  registering: boolean,
): { fields?: FieldErrors; message?: string } {
  if (isAxiosError<ApiErrorResponse>(error)) {
    const { status, data } = error.response ?? {}
    const detail = data?.detail
    if (registering && status === 409 && typeof detail === 'string')
      return { fields: { email: detail } }
    if (!registering && status === 401)
      return { message: 'Invalid email or password.' }

    if (status === 422 && Array.isArray(detail)) {
      const fields: FieldErrors = {}
      for (const issue of detail) {
        const field = issue.loc.at(-1)
        if (field === 'name' || field === 'email' || field === 'password')
          fields[field] = issue.msg
      }
      if (Object.keys(fields).length) return { fields }
      return { message: 'Check your details and try again.' }
    }
  }
  return {
    message: registering
      ? 'Could not create your account. Try again.'
      : 'Could not sign in. Try again.',
  }
}
