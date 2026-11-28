/**
 * What the OIDC callback hands the handover page (ADR-0033 Entscheidung 12): provider access
 * token and handover code, for the one `redeem` call. A module variable, not storage: both pages
 * are the same page load, and neither value is written where a later session could read it.
 */
export interface PendingHandover {
  /** The raw handover code from the link. */
  code: string
  /** The access token the provider issued - held for the redemption and then dropped. */
  providerToken: string
}

let pending: PendingHandover | null = null

export function setPendingHandover(handover: PendingHandover): void {
  pending = handover
}

/**
 * Reads the pending handover without consuming it (safe during render);
 * {@link clearPendingHandover} drops it.
 */
export function peekPendingHandover(): PendingHandover | null {
  return pending
}

export function clearPendingHandover(): void {
  pending = null
}

/**
 * Non-secret per-tab note in `sessionStorage` that a handover redirect is under way. On return
 * the start-up must not restore the local session (no authenticated call before redemption,
 * ADR-0033 Entscheidung 12), and the callback page must leave navigation to the handover page.
 */
const IN_FLIGHT_KEY = 'opaa.handover.inFlight'

export function markHandoverInFlight(): void {
  try {
    sessionStorage.setItem(IN_FLIGHT_KEY, '1')
  } catch {
    // storage may be unavailable (private mode); the flow then simply takes the ordinary path
  }
}

export function isHandoverInFlight(): boolean {
  try {
    return sessionStorage.getItem(IN_FLIGHT_KEY) !== null
  } catch {
    return false
  }
}

export function clearHandoverInFlight(): void {
  try {
    sessionStorage.removeItem(IN_FLIGHT_KEY)
  } catch {
    // nothing to clear if it could never be written
  }
}
