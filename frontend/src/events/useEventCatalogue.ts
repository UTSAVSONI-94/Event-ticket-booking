import { useEffect, useState } from 'react'
import { apiClient } from '../api/client'
import type { EventSearchParams, EventView } from '../api/types'

interface CatalogueResult {
  query: EventSearchParams
  events: EventView[]
  failed: boolean
}

const emptyCatalogue: EventView[] = []

export function useEventCatalogue() {
  const [query, setQuery] = useState<EventSearchParams>({})
  const [result, setResult] = useState<CatalogueResult>()
  const filtering = Object.keys(query).length > 0

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    const endpoint = filtering ? '/api/events/search' : '/api/events'

    void apiClient
      .get<EventView[]>(endpoint, {
        params: filtering ? query : undefined,
        signal,
      })
      .then(
        ({ data }) => {
          if (!signal.aborted) setResult({ query, events: data, failed: false })
        },
        () => {
          if (!signal.aborted) setResult({ query, events: [], failed: true })
        },
      )

    return () => controller.abort()
  }, [filtering, query])

  return {
    applyFilters: setQuery,
    reload: () => setQuery((current) => ({ ...current })),
    filtering,
    loading: result?.query !== query,
    failed: result?.query === query && result.failed,
    events: result?.events ?? emptyCatalogue,
  }
}

export function useEventClock(
  events: readonly Pick<EventView, 'event_datetime'>[],
) {
  const [now, setNow] = useState(Date.now)

  useEffect(() => {
    let nextStart = Infinity
    for (const event of events) {
      const start = Date.parse(event.event_datetime)
      if (start > now) nextStart = Math.min(start, nextStart)
    }
    if (!Number.isFinite(nextStart)) return
    const delay = Math.min(2_147_483_647, Math.max(0, nextStart - Date.now()))
    const timer = window.setTimeout(() => setNow(Date.now()), delay)
    return () => window.clearTimeout(timer)
  }, [events, now])

  return now
}
