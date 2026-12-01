import { apiClient } from '@/shared/api/api'
import type { Tip } from '@/shared/session/types'

/** Switches the context tips of the own account on or off ("Tipps anzeigen", "Keine Tipps mehr"). */
export async function setTipsEnabled(enabled: boolean): Promise<void> {
  await apiClient.put('/v1/me/tips', { enabled })
}

/** Marks one context tip as seen for the own account (idempotent). */
export async function markTipSeen(tip: Tip): Promise<void> {
  await apiClient.put('/v1/me/tips/seen', { tip })
}

/** Forgets every seen tip of the own account, so each appears again once ("Tipps zurücksetzen"). */
export async function resetSeenTips(): Promise<void> {
  await apiClient.delete('/v1/me/tips/seen')
}
