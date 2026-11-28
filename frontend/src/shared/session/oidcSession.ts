import { UserManager, WebStorageStateStore } from 'oidc-client-ts'
import type { SignInProvider } from './types'
import { clearSilentSignInFlow, markSilentSignInFlow } from './silentSignIn'
import { writeStorage } from '../utils/storage'
import { FLOW_PROVIDER_STORAGE_KEY } from './authState'
import type { AuthGet, AuthSet } from './authState'

// Module-scoped rather than store state: the managers of the providers that are not the active one
// are plumbing for a sign-in that has not started, not UI state.
let userManagers: Map<string, UserManager> = new Map()

export function createOidcSession(set: AuthSet, get: AuthGet) {
  /** One manager per provider, its session events wired exactly once. */
  function createUserManager(provider: SignInProvider): UserManager {
    const userManager = new UserManager({
      authority: provider.issuerUri,
      client_id: provider.clientId,
      redirect_uri: `${window.location.origin}/auth/callback`,
      post_logout_redirect_uri: window.location.origin,
      response_type: 'code',
      scope: 'openid profile email',
      userStore: new WebStorageStateStore({ store: sessionStorage }),
      // the sign-in state (PKCE verifier) stays in this tab too, next to the flow's provider
      stateStore: new WebStorageStateStore({ store: sessionStorage }),
      // Background renewal via the refresh token, not an iframe renew, which would fail anyway
      // under `frame-ancestors 'none'` (frontend/nginx.conf).
      automaticSilentRenew: true,
      accessTokenExpiringNotificationTimeInSeconds: 60,
    })
    // Keep the store's token current for the lifetime of the session - UserLoaded also
    // fires after every automatic silent renew. Only the active manager ever loads a user, so
    // listening on every manager is harmless and saves re-wiring on activation.
    userManager.events.addUserLoaded((user) => {
      if (get().userManager !== userManager) return
      set((state) => ({
        token: user.access_token,
        // A silent renew may resolve after expireSession() reset the store; only rejoin a known
        // session, never start one from this event.
        isAuthenticated: state.user !== null ? true : state.isAuthenticated,
      }))
    })
    userManager.events.addUserUnloaded(() => {
      if (get().userManager !== userManager) return
      set({ token: null, isAuthenticated: false })
    })
    userManager.events.addSilentRenewError((err) => {
      // Never log the error object: ErrorResponse carries the failed token request including
      // the refresh_token in `form`. No logout here; the response interceptor retries the renew.
      const message = err instanceof Error ? err.message : String(err)
      console.error('Silent token renew failed', message)
    })
    return userManager
  }

  /**
   * Makes `providerId`'s manager the active one. `remember` pins the provider for this tab (a
   * flow started, a session found); the pre-activation of the suggested provider before any flow
   * leaves nothing behind.
   */
  function activate(providerId: string, remember: boolean): UserManager | null {
    const userManager = userManagers.get(providerId) ?? null
    if (!userManager) return null
    if (remember) writeStorage(sessionStorage, FLOW_PROVIDER_STORAGE_KEY, providerId)
    set({ userManager, activeProviderId: providerId })
    return userManager
  }

  /**
   * Opens every sign-in flow: activates and pins the manager and writes the flow-kind note, so a
   * stale note cannot rob the next flow of its error. `null` and no writes for a vanished provider.
   */
  function beginSignInFlow(providerId: string, options?: { silent?: boolean }): UserManager | null {
    if (!get().providers.some((p) => p.id === providerId)) return null
    const userManager = activate(providerId, true)
    if (!userManager) return null
    if (options?.silent) markSilentSignInFlow()
    else clearSilentSignInFlow()
    return userManager
  }

  /** Drops the local session of the active manager (never the provider's own session). */
  function dropLocalSession() {
    const { userManager } = get()
    writeStorage(sessionStorage, FLOW_PROVIDER_STORAGE_KEY, null)
    void userManager?.removeUser()
  }

  /** Builds one manager per provider of the configuration just loaded, replacing all earlier ones. */
  function installUserManagers(providers: SignInProvider[]) {
    userManagers = new Map(providers.map((p) => [p.id, createUserManager(p)]))
  }

  function hasUserManager(providerId: string): boolean {
    return userManagers.has(providerId)
  }

  return { activate, beginSignInFlow, dropLocalSession, installUserManagers, hasUserManager }
}

export type OidcSession = ReturnType<typeof createOidcSession>
