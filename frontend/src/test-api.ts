import {
  AxiosError,
  AxiosHeaders,
  type AxiosAdapter,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from 'axios'
import { render } from '@testing-library/react'
import { createElement } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, vi } from 'vitest'
import { apiClient } from './api/client'
import type { User } from './api/types'
import { App } from './App'

export const tokenKey = 'evently.access_token'
export const regularUser: User = {
  id: 1,
  name: 'Ada',
  email: 'ada@example.com',
  role: 'user',
}
export const adminUser: User = {
  id: 2,
  name: 'Admin',
  email: 'admin@example.com',
  role: 'admin',
}

export function testToken(expiresInSeconds = 1800) {
  return `header.${btoa(JSON.stringify({ exp: Date.now() / 1000 + expiresInSeconds }))}.signature`
}

export const adapter = vi.fn<AxiosAdapter>()
export const eventsAdapter = vi.fn<AxiosAdapter>()
export const bookingsAdapter = vi.fn<AxiosAdapter>()
const originalAdapter = apiClient.defaults.adapter

beforeEach(() => {
  sessionStorage.clear()
  adapter.mockReset()
  adapter.mockRejectedValue(new Error('Unexpected API request in test'))
  eventsAdapter.mockReset()
  eventsAdapter.mockImplementation(async (config) => reply(config, []))
  bookingsAdapter.mockReset()
  bookingsAdapter.mockImplementation(async (config) => reply(config, []))
  apiClient.defaults.adapter = (config) => {
    if (config.url?.startsWith('/api/events')) return eventsAdapter(config)
    if (config.url?.startsWith('/api/bookings')) return bookingsAdapter(config)
    return adapter(config)
  }
})

afterEach(() => {
  apiClient.defaults.adapter = originalAdapter
  sessionStorage.clear()
})

export function reply(
  config: InternalAxiosRequestConfig,
  data: unknown,
  status = 200,
) {
  const response: AxiosResponse = {
    config,
    data,
    status,
    statusText: '',
    headers: new AxiosHeaders(),
  }
  if (status >= 400)
    throw new AxiosError(
      'Request failed',
      undefined,
      config,
      undefined,
      response,
    )
  return response
}

export function visit(path: string) {
  return render(
    createElement(MemoryRouter, { initialEntries: [path] }, createElement(App)),
  )
}
