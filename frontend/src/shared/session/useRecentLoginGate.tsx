import { useEffect, useRef, useState } from 'react'
import { notify } from '../stores/notificationStore'
import {
  consumeRecentLoginReturn,
  isRecentLoginRequired,
  recentLoginRefusalMessage,
} from './recentLogin'
import RecentLoginDialog from '../ui/RecentLoginDialog'

/**
 * The page returned from a forced provider sign-in and the act is still to repeat. Held until
 * the next gated attempt settles, so a provider ignoring the demand cannot loop the person.
 */
let providerReturnPending = false

/**
 * Takes the return from a sign-in at the provider for the page that renders it and says `hint`.
 * The return stays pending only while the page is mounted: leaving the page drops it, so another
 * page never reads it as its own. The ref carries the state across StrictMode's remount.
 */
export function useProviderReturn(hint: string): void {
  const pending = useRef<boolean | null>(null)
  useEffect(() => {
    if (pending.current === null) {
      pending.current = consumeRecentLoginReturn()
      if (pending.current) notify(hint, 'info')
    }
    providerReturnPending = pending.current
    return () => {
      pending.current = providerReturnPending
      providerReturnPending = false
    }
  }, [hint])
}

/** For tests: no return pending. */
export function resetProviderReturn(): void {
  providerReturnPending = false
}

/**
 * An act requiring a recent sign-in: `refusal` turns `RECENT_LOGIN_REQUIRED` into the
 * confirmation dialog and repeats the act; `dialog` must be rendered.
 */
export function useRecentLoginGate(purpose: string) {
  const [retry, setRetry] = useState<(() => void) | null>(null)

  /**
   * `null` when `err` is not the refusal; `''` when the confirmation opened; otherwise the sentence
   * to show, because the refusal stands even after a confirmation.
   */
  function refusal(err: unknown, again: () => void, afterConfirmation: boolean): string | null {
    if (!isRecentLoginRequired(err)) return null
    const afterProviderSignIn = !afterConfirmation && providerReturnPending
    providerReturnPending = false
    if (afterConfirmation || afterProviderSignIn) {
      return recentLoginRefusalMessage(afterProviderSignIn)
    }
    setRetry(() => again)
    return ''
  }

  /** The act went through: a pending return from the provider is used up. */
  function settled(): void {
    providerReturnPending = false
  }

  const dialog = (
    <RecentLoginDialog
      open={retry !== null}
      purpose={purpose}
      onConfirmed={() => {
        const again = retry
        setRetry(null)
        again?.()
      }}
      onClose={() => setRetry(null)}
    />
  )

  return { refusal, settled, dialog }
}
