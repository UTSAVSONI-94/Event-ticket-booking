import { createContext, useContext } from 'react'
import type { AccessToken, User } from '../api/types'

export interface AuthContextValue {
  status: 'anonymous' | 'authenticated' | 'restoring' | 'unavailable'
  user: User | null
  signIn: (result: AccessToken) => void
  signOut: () => void
  retryRestore: () => void
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth requires an AuthProvider')
  return value
}
