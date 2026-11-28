import { bumpSessionEpoch } from './sessionEpoch'

/** A zustand store whose state offers `reset()`. */
export interface SessionStore {
  getState: () => { reset: () => void }
}

const sessionStores = new Set<SessionStore>()

/**
 * Registers a store of the signed-in session; every sign-out, expiry and handover resets it.
 * Called by the store's module right after `create()`. Device settings (`useUiStore`) stay out.
 */
export function registerSessionStore(store: SessionStore): void {
  sessionStores.add(store)
}

/** The registered stores, in registration order. */
export function registeredSessionStores(): readonly SessionStore[] {
  return [...sessionStores]
}

export function resetAllStores(): void {
  // Bumped before any reset() runs: an async action that captured the epoch earlier skips its
  // write-back once its await resolves (see sessionEpoch.ts).
  bumpSessionEpoch()
  sessionStores.forEach((store) => store.getState().reset())
}
