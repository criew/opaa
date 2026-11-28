import axios, { AxiosError } from 'axios'
import type { HealthResponse } from './types'
import { isErrorResponse } from './types'
import { setupAuthInterceptors } from './apiInterceptors'
import { useAuthStore } from '../session/authStore'

const client = axios.create({
  baseURL: '/api',
})

/**
 * The one configured axios instance - interceptors, base URL, auth header. Every endpoint module
 * (`chatApi.ts`, `libraryApi.ts`, ...) shares it instead of building a second one that would miss
 * the token refresh.
 */
export const apiClient = client

setupAuthInterceptors(
  client,
  () => useAuthStore.getState().getAccessToken(),
  () => useAuthStore.getState().renewToken(),
  (reason) => useAuthStore.getState().expireSession(reason),
  (reason) => useAuthStore.getState().requirePasswordChange(reason),
)

/**
 * Rethrows a failed request as an Error with the backend's German message; `cause` keeps the
 * AxiosError for callers that tell statuses apart. The upload context translates the proxy's bare
 * 413 page into a file-size message.
 */
export function normalizeError(err: unknown, context?: 'upload'): never {
  if (err instanceof AxiosError) {
    const data = err.response?.data

    // `cause` keeps the original AxiosError reachable for callers that must tell e.g. a 404 apart.
    if (isErrorResponse(data)) {
      throw new Error(data.error, { cause: err })
    }

    // The reverse proxy (frontend/nginx.conf) answers oversized uploads with a bare HTML 413, not
    // an ErrorResponse; map it to a German message.
    if (err.response?.status === 413 && context === 'upload') {
      throw new Error('Die Datei ist zu groß für den Upload. Bitte eine kleinere Datei wählen.', {
        cause: err,
      })
    }

    if (err.response?.status) {
      throw new Error(`HTTP ${err.response.status}: ${err.message}`, { cause: err })
    }

    throw new Error(err.message, { cause: err })
  }
  throw err
}

/** Sends a request and resolves with its body; a failure rejects as {@link normalizeError} shapes it. */
export async function apiRequest<T>(
  send: () => Promise<{ data: T }>,
  context?: 'upload',
): Promise<T> {
  try {
    return (await send()).data
  } catch (err) {
    normalizeError(err, context)
  }
}

export async function getHealth(): Promise<HealthResponse> {
  return apiRequest(() => client.get<HealthResponse>('/health'))
}
