/**
 * Automatic sign-in with a running provider session: one `prompt=none` redirect from the sign-in
 * page. A full-page redirect, as an iframe is blocked by `frame-ancestors 'none'` (ADR-0005), so
 * both notes live per tab in `sessionStorage`; neither is a secret.
 */

/** One automatic attempt per tab; a second one would repeat a refusal the person already has. */
const SPENT_KEY = 'opaa.oidc.silentSignInSpent'

/** Whether the redirect currently under way is the automatic one rather than a deliberate one. */
const FLOW_KEY = 'opaa.oidc.silentSignInFlow'

/**
 * Stand-in for a note whose write did not stick (full quota, blocked site data): reading storage
 * would say "not spent" forever and leave the sign-in page waiting. Set only on a failed write.
 */
let spentWithoutStorage = false

function read(key: string): boolean {
  try {
    return sessionStorage.getItem(key) !== null
  } catch {
    return false
  }
}

/** Whether the note stuck; `false` where the storage refused it or is not there at all. */
function write(key: string, set: boolean): boolean {
  try {
    if (set) sessionStorage.setItem(key, '1')
    else sessionStorage.removeItem(key)
    return true
  } catch {
    return false
  }
}

/**
 * Spends this tab's one automatic attempt; every sign-in does, so returning to the sign-in page
 * shows it instead of redirecting again.
 */
export function spendSilentSignIn(): void {
  if (!write(SPENT_KEY, true)) spentWithoutStorage = true
}

export function isSilentSignInSpent(): boolean {
  return spentWithoutStorage || read(SPENT_KEY)
}

export function markSilentSignInFlow(): void {
  write(FLOW_KEY, true)
}

export function isSilentSignInFlow(): boolean {
  return read(FLOW_KEY)
}

export function clearSilentSignInFlow(): void {
  write(FLOW_KEY, false)
}

/**
 * Whether the provider refused the authorization request (an `ErrorResponse` with OAuth error
 * code, e.g. `login_required`, OIDC Core 3.1.2.6) rather than something failing on the way. Any
 * code reads the same to the person.
 */
export function isAuthorizationRefusal(err: unknown): boolean {
  return authorizationErrorCode(err) !== null
}

/** The OAuth error code of a refusal, for the log line that keeps it from going unnoticed. */
export function authorizationErrorCode(err: unknown): string | null {
  if (typeof err !== 'object' || err === null || !('error' in err)) return null
  const code = (err as { error: unknown }).error
  return typeof code === 'string' && code.length > 0 ? code : null
}
