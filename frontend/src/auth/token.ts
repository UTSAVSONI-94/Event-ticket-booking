const storageKey = 'evently.access_token'
const sessionEvents = new EventTarget()

export function getAccessToken() {
  return sessionStorage.getItem(storageKey)
}

export function storeAccessToken(token: string) {
  sessionStorage.setItem(storageKey, token)
}

export function clearAccessToken(expectedToken = getAccessToken()) {
  if (!expectedToken || expectedToken !== getAccessToken()) return
  sessionStorage.removeItem(storageKey)
  sessionEvents.dispatchEvent(
    new CustomEvent('expired', { detail: expectedToken }),
  )
}

export function onSessionEnded(listener: (token: string) => void) {
  const handler = (event: Event) =>
    listener((event as CustomEvent<string>).detail)
  sessionEvents.addEventListener('expired', handler)
  return () => sessionEvents.removeEventListener('expired', handler)
}

export function tokenExpiresAt(token: string): number | null {
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    const { exp } = JSON.parse(atob(payload)) as { exp?: unknown }
    return typeof exp === 'number' && Number.isFinite(exp) ? exp * 1000 : null
  } catch {
    return null
  }
}
