import {
  markTipSeen,
  resetSeenTips as resetSeenTipsOnServer,
  setTipsEnabled as setTipsEnabledOnServer,
} from '@/features/auth'
import { useAuthStore } from '@/shared/session/authStore'
import type { AuthUser, Tip } from '@/shared/session/types'
import { useFeatureEnabled } from '@/shared/session/useFeatureEnabled'

function updateUser(change: (user: AuthUser) => Partial<AuthUser>): void {
  useAuthStore.setState((state) =>
    state.user ? { user: { ...state.user, ...change(state.user) } } : {},
  )
}

/**
 * Tips can show at all: the quick tour is switched on and the server says explicitly that the
 * person wants them; a missing field (an older backend) never shows one.
 */
export function useTipsOffered(): boolean {
  const enabled = useFeatureEnabled('quickTour')
  const wanted = useAuthStore((s) => s.user?.tipsEnabled)
  return enabled && wanted !== undefined
}

/** Tips show: offered, switched on by the person, and the seen ones are known. */
export function useTipsActive(): boolean {
  const offered = useTipsOffered()
  const user = useAuthStore((s) => s.user)
  return offered && user?.tipsEnabled === true && Array.isArray(user.seenTips)
}

/**
 * The person has dealt with `tip` ("Verstanden" or a click on its element): it is gone at once and
 * for good. A failed call leaves it gone without a message, like the hint of the tour; the server's
 * value decides again on the next load.
 */
export function seeTip(tip: Tip): void {
  updateUser((user) => ({ seenTips: [...new Set([...(user.seenTips ?? []), tip])] }))
  markTipSeen(tip).catch(() => undefined)
}

/** "Keine Tipps mehr" and the switch "Tipps anzeigen" of the settings. */
export function setTipsEnabled(enabled: boolean): Promise<void> {
  const previous = useAuthStore.getState().user?.tipsEnabled
  updateUser(() => ({ tipsEnabled: enabled }))
  return setTipsEnabledOnServer(enabled).catch((error: unknown) => {
    updateUser(() => ({ tipsEnabled: previous }))
    throw error
  })
}

/** "Tipps zurücksetzen": every tip appears again, once each. */
export async function resetSeenTips(): Promise<void> {
  await resetSeenTipsOnServer()
  updateUser(() => ({ seenTips: [] }))
}
