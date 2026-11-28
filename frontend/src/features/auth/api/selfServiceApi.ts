import axios from 'axios'
import type { FieldError } from '@/shared/session/types'
import { authClient, FieldValidationError, retryAfterSecondsOf } from '@/shared/session/authApi'

/**
 * The public self-service endpoints of local accounts (ADR-0033, Entscheidung 11): no session,
 * rate-limited, and never more telling than the backend. "Passwort vergessen" and the registration
 * answer the same whether or not an account exists; every unusable link is `TOKEN_INVALID`.
 */
const LOCAL_AUTH_BASE = '/v1/auth/local'

/** The stable code a 400 carries when the link itself is the problem, not the password. */
const TOKEN_INVALID = 'TOKEN_INVALID'

/**
 * The link cannot be redeemed, deliberately without a reason: unknown, expired, consumed, other
 * purpose and locked account all arrive alike.
 */
export class LinkInvalidError extends Error {
  constructor() {
    super(TOKEN_INVALID)
    this.name = 'LinkInvalidError'
  }
}

/** A 429; `retryAfterSeconds` is the `Retry-After` header, null when it is absent or unusable. */
export class RateLimitedError extends Error {
  readonly retryAfterSeconds: number | null

  constructor(retryAfterSeconds: number | null) {
    super('TOO_MANY_REQUESTS')
    this.name = 'RateLimitedError'
    this.retryAfterSeconds = retryAfterSeconds
  }
}

/**
 * The flow does not exist in this installation; the backend answers like an unknown route (404).
 * Pages normally know this from `/auth/config`, unless a switch changes before submission.
 */
export class FlowUnavailableError extends Error {
  constructor() {
    super('NOT_FOUND')
    this.name = 'FlowUnavailableError'
  }
}

/**
 * Translates a refused self-service call into the error class its page distinguishes. A 5xx, a
 * network failure or a timeout passes unchanged, so the page can say "not submitted".
 */
function rethrowAsSelfServiceFailure(err: unknown, fallbackMessage: string): never {
  if (axios.isAxiosError(err) && err.response) {
    const status = err.response.status
    if (status === 429) throw new RateLimitedError(retryAfterSecondsOf(err))
    if (status === 404) throw new FlowUnavailableError()
    if (status === 400) {
      const body = err.response.data as
        { code?: string; error?: string; fieldErrors?: FieldError[] } | undefined
      if (body?.code === TOKEN_INVALID) throw new LinkInvalidError()
      throw new FieldValidationError(body?.fieldErrors ?? [], body?.error ?? fallbackMessage)
    }
  }
  throw err
}

/** Redeems an invitation or a password-reset link; the page need not know which kind it is. */
export async function setPassword(token: string, newPassword: string): Promise<void> {
  try {
    await authClient.post(`${LOCAL_AUTH_BASE}/set-password`, { token, newPassword })
  } catch (err) {
    rethrowAsSelfServiceFailure(err, 'Das Passwort wurde nicht angenommen.')
  }
}

/** Asks for a password-reset link. Answers 204 whether or not an account exists. */
export async function forgotPassword(email: string): Promise<void> {
  try {
    await authClient.post(`${LOCAL_AUTH_BASE}/forgot-password`, { email })
  } catch (err) {
    rethrowAsSelfServiceFailure(err, 'Die Anfrage wurde nicht angenommen.')
  }
}

/**
 * Registers an account; answers 202 whether or not one was created. Carries no password: it is set
 * with the verification link, so nobody can register someone else's address with a password.
 */
export async function register(email: string): Promise<void> {
  try {
    await authClient.post(`${LOCAL_AUTH_BASE}/register`, { email })
  } catch (err) {
    rethrowAsSelfServiceFailure(err, 'Die Registrierung wurde nicht angenommen.')
  }
}

/**
 * Completes a self-registration: confirms the address and sets name and password in one step; sent
 * by the page's form, never by the link. A refused field leaves the link open.
 */
export async function confirmRegistration(
  token: string,
  displayName: string,
  newPassword: string,
): Promise<void> {
  try {
    await authClient.post(`${LOCAL_AUTH_BASE}/confirm-registration`, {
      token,
      displayName,
      newPassword,
    })
  } catch (err) {
    // During a rolling update an older backend answers this anonymous call with 401: that is
    // "not yet available", not a dead link.
    if (axios.isAxiosError(err) && err.response?.status === 401) throw new FlowUnavailableError()
    rethrowAsSelfServiceFailure(err, 'Die Bestätigung war nicht möglich.')
  }
}
