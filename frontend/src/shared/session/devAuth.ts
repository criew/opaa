/**
 * Dev-mode user selection: in `dev` auth mode the backend takes the user from a request header
 * (`io.opaa.auth.DevAuthFilter`); `?devUser=<subject>` sets it and is remembered for the browser
 * session. Local development and E2E only; unused in `oidc` mode.
 */
const DEV_USER_STORAGE_KEY = 'opaa.devAuth.user'

export const DEV_USER_HEADER = 'X-OPAA-Dev-User'

/**
 * Reads the dev user from the URL, falling back to the one remembered for this session. A
 * `?devUser=` parameter always wins and replaces what was remembered before.
 */
export function resolveDevUser(): string | null {
  const fromQuery = new URLSearchParams(window.location.search).get('devUser')
  if (fromQuery) {
    sessionStorage.setItem(DEV_USER_STORAGE_KEY, fromQuery)
    return fromQuery
  }
  return sessionStorage.getItem(DEV_USER_STORAGE_KEY)
}

export function getDevUser(): string | null {
  return sessionStorage.getItem(DEV_USER_STORAGE_KEY)
}

export function clearDevUser(): void {
  sessionStorage.removeItem(DEV_USER_STORAGE_KEY)
}
