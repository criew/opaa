import type { StoreApi } from 'zustand'
import type { UserManager } from 'oidc-client-ts'
import type {
  AuthMode,
  AuthUser,
  FeatureFlags,
  LocalAccountsConfig,
  PasswordChangeReason,
  SessionKind,
  SignInProvider,
} from './types'
import type { SessionExpiredReason } from '../api/apiInterceptors'
import type { LocalSession } from './localSession'
import type { OidcSession } from './oidcSession'

/**
 * Multi-provider sign-in (ADR-0025): one UserManager per provider on `<origin>/auth/callback`,
 * the flow's provider per tab in sessionStorage. A local session (ADR-0033) keeps its token in
 * memory and is restored via the HttpOnly refresh cookie.
 */
export const FLOW_PROVIDER_STORAGE_KEY = 'opaa.oidc.flowProvider'
export const LAST_PROVIDER_STORAGE_KEY = 'opaa.oidc.lastProvider'

/**
 * What a sign-in carries through the provider redirect. oidc-client-ts keeps it with the sign-in
 * state of exactly this flow (this tab's sessionStorage) and hands it back from
 * `signinRedirectCallback()`; it is still read as untrusted input.
 */
export interface SignInState {
  handoverCode?: unknown
  returnTo?: unknown
  /** The sign-in was forced to confirm a recent one (see `recentLogin.ts`). */
  recentLogin?: unknown
}

/**
 * What a completed provider callback was. `returnTo` is always a same-origin path (the route the
 * sign-in was started for, or the chat page), also on a refusal.
 */
export type OidcCallbackOutcome =
  | { kind: 'session'; returnTo: string }
  | { kind: 'handover' }
  /** The provider turned the automatic attempt down - no failure of anybody's. */
  | { kind: 'silent-refused'; returnTo: string }
  | { kind: 'failed' }

export interface AuthState {
  mode: AuthMode | null
  user: AuthUser | null
  token: string | null
  isAuthenticated: boolean
  isLoading: boolean
  /** A sign-in redirect is being prepared (discovery fetch) - the page shows it as such. */
  isSigningIn: boolean
  error: string | null
  /** The enabled providers in sign-in page order (oidc mode); empty otherwise. */
  providers: SignInProvider[]
  /** The manager of the active session or of the running sign-in flow; null before either. */
  userManager: UserManager | null
  /** Which of {@link providers} {@link userManager} belongs to. */
  activeProviderId: string | null
  /** What local accounts offer right now (ADR-0033); switched off until the config says otherwise. */
  localAccounts: LocalAccountsConfig
  /**
   * The installation-wide feature flags (ADR-0044) from the public configuration, known before
   * and after sign-in. A flag that is absent counts as on; read them through {@link
   * isFeatureEnabled} or `useFeatureEnabled`, never by indexing this object.
   */
  features: FeatureFlags
  /**
   * The installation waits for its set-up (ADR-0060): the frame shows only the assistant. From
   * the public configuration; `false` while it is unknown or could not be read.
   */
  installationPending: boolean
  /** The kind of the active session, or of the sign-in under way; null while signed out. */
  sessionKind: SessionKind | null
  /** The account must set a new password before any route but /account/password answers. */
  passwordChangeRequired: boolean
  /** Why the change is demanded - the sentence the password page shows. */
  passwordChangeReason: PasswordChangeReason | null
  /**
   * The person signed out on purpose. The route left behind is then no return target: the next
   * sign-in in this tab may be somebody else. A session that ended on its own clears it again.
   */
  signedOut: boolean
  /**
   * A sign-out is on its way to the end-session endpoint; oidc-client-ts removes the user before
   * the browser leaves, so this keeps the login page from showing in between.
   */
  isSigningOut: boolean

  initialize: () => Promise<void>
  /**
   * Re-reads what `GET /api/v1/auth/config` says about the sign-in - operating mode, providers and
   * the local-accounts block - and touches nothing about the session. Unlike {@link initialize} it
   * therefore never signs anybody in.
   */
  refreshPublicAuthConfig: () => Promise<void>
  /**
   * Starts the sign-in at `providerId` (default: the suggested one). `silent` sends `prompt=none`
   * and belongs to {@link AuthState.attemptSilentSignIn} alone. `returnTo` comes back from
   * {@link handleOidcCallback}.
   */
  loginOidc: (
    providerId?: string,
    options?: { silent?: boolean; returnTo?: string },
  ) => Promise<void>
  /**
   * One `prompt=none` redirect to the suggested provider, answered with a session or a refusal.
   * Answers whether it was made: not without a provider, with a session, after this tab's attempt
   * or while a message on the page would be carried away unread.
   */
  attemptSilentSignIn: (returnTo?: string) => Promise<boolean>
  /**
   * Whether that attempt is still to come; the sign-in page shows itself busy meanwhile so its
   * tiles are not clickable before the redirect leaves.
   */
  isSilentSignInPending: () => boolean
  /**
   * Completes the provider redirect: an ordinary session, a handover whose provider token waits in
   * {@link ./handoverFlow} without any authenticated call (ADR-0033, Entscheidung 12), or a failure
   * in {@link AuthState.error}.
   */
  handleOidcCallback: () => Promise<OidcCallbackOutcome>
  /**
   * Starts the provider sign-in of a handover: the code rides through the redirect in
   * oidc-client-ts's own sign-in state, so the page that comes back has it without any storage of
   * our own. The provider is the one the handover names - never one the person picks.
   */
  startHandoverSignIn: (providerId: string, code: string) => Promise<boolean>
  /**
   * Takes up the provider session right after a redeemed handover: the local session of this
   * browser is over for good, and the account now answers under the provider identity.
   */
  completeHandover: (providerToken: string) => Promise<void>
  /**
   * Signs in with an account of this installation. Returns whether it worked; the reason of a
   * refusal is in {@link AuthState.error}, in one wording for every refused sign-in.
   */
  loginLocal: (email: string, password: string) => Promise<boolean>
  /**
   * Changes the password of the signed-in local account and adopts the session the backend mints
   * in the same answer, which clears {@link AuthState.passwordChangeRequired}.
   */
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>
  /**
   * Confirms the sign-in of the local session with its password for an operation that requires a
   * recent one, and adopts the access token the backend mints for it. A wrong password rejects with
   * a `FieldValidationError` and counts as a failed attempt.
   */
  confirmSignInWithPassword: (password: string) => Promise<void>
  /**
   * Confirms the sign-in of the provider session by a sign-in forced at the provider (`prompt=login`,
   * `max_age=0`). The page leaves; the callback returns to `returnTo` and marks the return for
   * `consumeRecentLoginReturn`. Rejects when the provider of the session is gone.
   */
  confirmSignInAtProvider: (returnTo: string) => Promise<void>
  logout: () => Promise<void>
  getAccessToken: () => Promise<string | null>
  // One silent renew via the refresh token (no iframe), used by the 401 interceptor before its
  // retry. Returns whether it succeeded.
  renewToken: () => Promise<boolean>
  // Second-failure branch of the 401 handling: resets local state without signoutRedirect(), so
  // the IdP session survives. logout() stays the full sign-out.
  expireSession: (reason?: SessionExpiredReason) => void
  /** The 403 of the forced password change (ADR-0033, Entscheidung 8), from the interceptor. */
  requirePasswordChange: (reason: PasswordChangeReason | null) => void
  /** The provider the sign-in page proposes: the one used last, else the default, else the first. */
  suggestedProvider: () => SignInProvider | null
}

export type AuthSet = StoreApi<AuthState>['setState']
export type AuthGet = StoreApi<AuthState>['getState']

/** What every action group of the store works with: its setter and getter and the session plumbing. */
export interface AuthStoreContext {
  set: AuthSet
  get: AuthGet
  oidc: OidcSession
  local: LocalSession
}
