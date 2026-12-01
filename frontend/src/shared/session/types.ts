import type { components } from '../api/generated/api'

export type AuthMode = 'oidc' | 'dev'

export type AuthConfigResponse = components['schemas']['AuthConfigResponse']

export type SignInProvider = components['schemas']['OidcSignInProvider']

export type LocalAccountsConfig = components['schemas']['LocalAccountsConfig']

/** The installation-wide feature flags (ADR-0044), one boolean per flag. */
export type FeaturesConfig = components['schemas']['FeaturesConfig']

/** The name of one installation-wide feature flag, e.g. `metadata`. */
export type FeatureName = keyof FeaturesConfig

/**
 * The feature flags as the store keeps them: a flag that is absent counts as on, so an older
 * backend or a flag newer than the backend never switches a feature off by accident.
 */
export type FeatureFlags = Partial<FeaturesConfig>

export type LocalTokenResponse = components['schemas']['LocalTokenResponse']

export type PasswordChangeReason = components['schemas']['PasswordChangeReason']

export type FieldError = components['schemas']['FieldError']

/**
 * Which kind of session a tab holds (ADR-0033): a provider session managed by oidc-client-ts, or
 * a local one whose access token lives in memory only and is renewed through the HttpOnly refresh
 * cookie. Never both at once.
 */
export type SessionKind = 'oidc' | 'local'

/**
 * What local accounts offer right now. Absent from an older backend's response, in which case the
 * management counts as switched off.
 */
export const LOCAL_ACCOUNTS_DISABLED: LocalAccountsConfig = {
  enabled: false,
  selfRegistrationEnabled: false,
  passwordResetEnabled: false,
  passwordMinLength: 12,
}

export interface AuthConfig {
  mode: AuthMode
  /** The enabled providers a sign-in can start at, in sign-in page order; empty in dev mode. */
  providers: SignInProvider[]
  /** The LOCAL provider row, which never appears among {@link providers} (ADR-0033). */
  localAccounts?: LocalAccountsConfig
  /** The installation-wide feature flags (ADR-0044); absent from an older backend's response. */
  features?: FeatureFlags
  /** The installation waits for its set-up (ADR-0060). */
  installationPending?: components['schemas']['AuthConfigResponse']['installationPending']
}

/**
 * {@link AuthConfig} as {@link getAuthConfig} returns it, with `localAccounts` always present
 * ({@link LOCAL_ACCOUNTS_DISABLED} substituted).
 */
export interface ResolvedAuthConfig extends Omit<
  AuthConfig,
  'localAccounts' | 'features' | 'installationPending'
> {
  localAccounts: LocalAccountsConfig
  features: FeatureFlags
  /** The installation waits for its set-up (ADR-0060); `false` unless the backend says `true`. */
  installationPending: boolean
}

export type SystemRole = components['schemas']['SystemRole']

/** A context tip of the interface, shown once at its element. */
export type Tip = components['schemas']['Tip']

export interface AuthUser {
  id: string
  email: string | null
  displayName: string | null
  systemRole: SystemRole
  /**
   * The creation reason a system administrator recorded for a local account (ADR-0033,
   * Entscheidung 11): part of the person's own self-disclosure, which is why the user settings show
   * it. Absent for an account of an identity provider - it has none.
   */
  createdReason?: string | null
  /**
   * Whether the person has answered the "Neu hier?" hint of the quick tour. Absent from an older
   * backend, which means "no hint" - only an explicit `false` shows it.
   */
  quickTourHintDone?: boolean
  /**
   * Whether the person wants context tips. Absent from an older backend, which means "no tips" -
   * only an explicit `true` shows them.
   */
  tipsEnabled?: boolean
  /** The context tips the person has seen; a value this client does not know is ignored. */
  seenTips?: Tip[]
}

export type UserInfoResponse = components['schemas']['UserInfoResponse']
export type RoleChangeRequest = components['schemas']['RoleChangeRequest']
