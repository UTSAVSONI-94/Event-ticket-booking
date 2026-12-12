import { useEffect, useState, type ReactNode } from 'react'
import { apiClient } from '../api/client'
import type { AccessToken, User } from '../api/types'
import { AuthContext } from './context'
import {
  clearAccessToken,
  getAccessToken,
  onSessionEnded,
  storeAccessToken,
  tokenExpiresAt,
} from './token'

type Session =
  | { status: 'anonymous' }
  | { status: 'restoring' | 'unavailable'; token: string }
  | { status: 'authenticated'; token: string; user: User }

function initialSession(): Session {
  const token = getAccessToken()
  return token ? { status: 'restoring', token } : { status: 'anonymous' }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState(initialSession)
  const token = session.status === 'anonymous' ? null : session.token

  useEffect(
    () =>
      onSessionEnded((ended) => {
        setSession((current) =>
          current.status !== 'anonymous' && current.token === ended
            ? { status: 'anonymous' }
            : current,
        )
      }),
    [],
  )

  useEffect(() => {
    if (!token) return
    const deadline = tokenExpiresAt(token)
    if (deadline === null) return
    const timeout = window.setTimeout(
      () => clearAccessToken(token),
      Math.max(0, deadline - Date.now()),
    )
    return () => window.clearTimeout(timeout)
  }, [token])

  useEffect(() => {
    if (session.status !== 'restoring') return
    const { token } = session
    const deadline = tokenExpiresAt(token)
    if (deadline !== null && deadline <= Date.now()) return

    const controller = new AbortController()
    const isCurrent = () =>
      !controller.signal.aborted && getAccessToken() === token

    void apiClient
      .get<User>('/api/auth/me', { signal: controller.signal })
      .then(
        ({ data: user }) => {
          if (isCurrent()) setSession({ status: 'authenticated', token, user })
        },
        () => {
          if (isCurrent()) setSession({ status: 'unavailable', token })
        },
      )

    return () => controller.abort()
  }, [session])

  function signIn(result: AccessToken) {
    storeAccessToken(result.access_token)
    setSession({
      status: 'authenticated',
      token: result.access_token,
      user: result.user,
    })
  }

  function signOut() {
    clearAccessToken()
    setSession({ status: 'anonymous' })
  }

  function retryRestore() {
    setSession((current) =>
      current.status === 'unavailable'
        ? { status: 'restoring', token: current.token }
        : current,
    )
  }

  return (
    <AuthContext.Provider
      value={{
        status: session.status,
        user: session.status === 'authenticated' ? session.user : null,
        signIn,
        signOut,
        retryRestore,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}
