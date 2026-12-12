import axios, { isAxiosError } from 'axios'
import { clearAccessToken, getAccessToken } from '../auth/token'

export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000',
  allowAbsoluteUrls: false,
  timeout: 15_000,
  headers: { Accept: 'application/json' },
})

const publicAuthPaths = new Set(['/api/auth/login', '/api/auth/register'])

apiClient.interceptors.request.use((config) => {
  const token = getAccessToken()
  if (token && !publicAuthPaths.has(config.url ?? '')) {
    config.headers.set('Authorization', `Bearer ${token}`)
  }
  return config
})

apiClient.interceptors.response.use(undefined, (error: unknown) => {
  if (isAxiosError(error) && error.response?.status === 401) {
    const token = getAccessToken()
    // Only end the session for a 401 that carried its current token.
    if (
      token &&
      error.config?.headers.get('Authorization') === `Bearer ${token}`
    ) {
      clearAccessToken(token)
    }
  }
  return Promise.reject(error)
})
