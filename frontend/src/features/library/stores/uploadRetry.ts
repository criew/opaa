import { apiErrorStatus } from '@/shared/api/apiErrorDetails'
import { retryAfterSecondsOf } from '@/shared/session/authApi'

/**
 * The seconds a refused upload waits before resending: the `Retry-After` of a 429 (rate limit or
 * full processing queue), clamped to 1..60; null for any other failure.
 */
export function rateLimitWaitSeconds(err: unknown): number | null {
  if (apiErrorStatus(err) !== 429) return null
  return Math.min(Math.max(retryAfterSecondsOf(err) ?? 1, 1), 60)
}

/** Total 429 wait per file before the refusal counts as its error. */
export const MAX_RATE_LIMIT_WAIT_SECONDS = 300

/** Resolves after `ms`, or as soon as `signal` aborts; true when the full time passed. */
export function waitUnlessAborted(ms: number, signal?: AbortSignal): Promise<boolean> {
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve(false)
      return
    }
    const onAbort = () => {
      clearTimeout(timer)
      resolve(false)
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve(true)
    }, ms)
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}
