/**
 * Session epoch: resetAllStores() bumps it on every logout/reset. An async store action captures
 * it before awaiting and skips its write-back if it changed, so no stale data returns into a
 * reset store. One shared counter, in its own module so it can be read without the registry.
 */
let sessionEpoch = 0

/** The current epoch - callers capture this at the start of an async action, before any await. */
export function currentSessionEpoch(): number {
  return sessionEpoch
}

/** Bumps the epoch, invalidating every previously captured value. Called once by
 * resetAllStores(), never by an individual store. */
export function bumpSessionEpoch(): number {
  sessionEpoch += 1
  return sessionEpoch
}

/** True if `epoch` (captured earlier via currentSessionEpoch()) no longer matches the current
 * one, i.e. resetAllStores() ran at least once in between. */
export function isStaleSessionEpoch(epoch: number): boolean {
  return epoch !== sessionEpoch
}
