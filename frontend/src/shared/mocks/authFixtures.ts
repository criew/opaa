import type {
  AuthConfig,
  AuthUser,
  FeaturesConfig,
  LocalAccountsConfig,
  LocalTokenResponse,
  Tip,
} from '../session/types'

/**
 * The local account management as the mocks present it by default: switched off, like a fresh
 * installation (ADR-0033, Entscheidung 4). Tests that need the mask switch it on with
 * {@link setMockLocalAccounts}.
 */
export const mockLocalAccountsConfig: LocalAccountsConfig = {
  enabled: false,
  selfRegistrationEnabled: false,
  passwordResetEnabled: false,
  passwordMinLength: 12,
}

/** Every installation-wide feature flag switched on, as an installation without configuration. */
export const mockFeaturesConfig: FeaturesConfig = {
  promptLibraries: true,
  metadata: true,
  speechInput: true,
  externalAccess: true,
  chatUpload: true,
  quickTour: true,
}

export let mockAuthConfig: AuthConfig = {
  mode: 'dev',
  providers: [],
  localAccounts: mockLocalAccountsConfig,
  features: mockFeaturesConfig,
}

/** Switches the mocked local account management, e.g. to show the password mask. */
export function setMockLocalAccounts(localAccounts: Partial<LocalAccountsConfig>) {
  mockAuthConfig = {
    ...mockAuthConfig,
    localAccounts: {
      ...mockLocalAccountsConfig,
      ...mockAuthConfig.localAccounts,
      ...localAccounts,
    },
  }
}

/** Switches mocked feature flags (ADR-0044), e.g. `setMockFeatures({ metadata: false })`. */
export function setMockFeatures(features: Partial<FeaturesConfig>) {
  mockAuthConfig = {
    ...mockAuthConfig,
    features: { ...mockFeaturesConfig, ...mockAuthConfig.features, ...features },
  }
}

/** Puts the mocked auth config back to the default of a dev-mode installation. */
export function resetMockAuthConfig() {
  mockAuthConfig = {
    mode: 'dev',
    providers: [],
    localAccounts: mockLocalAccountsConfig,
    features: mockFeaturesConfig,
  }
}

/** The credentials the mocked local sign-in accepts; everything else is refused with 401. */
export const mockLocalAccount = {
  email: 'erika.muster@stadt.example',
  password: 'Mustergueltig-2026',
}

/** A minted local session as POST /api/v1/auth/local/{login,refresh,change-password} returns it. */
export const mockLocalTokenResponse: LocalTokenResponse = {
  accessToken: 'mock-local-access-token',
  expiresInSeconds: 900,
  passwordChangeRequired: false,
}

export const mockUser: AuthUser = {
  id: 'mock-user-id',
  email: 'admin@opaa.local',
  displayName: 'Admin',
  systemRole: 'SYSTEM_ADMIN',
}

/**
 * The quick tour's marker as the mocked GET /api/v1/auth/me reports it: `false` (hint shown) like a
 * fresh account, `undefined` like an older backend without the field.
 */
export let mockQuickTourHintDone: boolean | undefined = false

export function setMockQuickTourHintDone(done: boolean | undefined) {
  mockQuickTourHintDone = done
}

export function resetMockQuickTourHint() {
  mockQuickTourHintDone = false
  mockTips = { enabled: true, seen: [] }
}

/** The context tips as the mocked GET /api/v1/auth/me reports them: on, none seen. */
export let mockTips: { enabled: boolean; seen: Tip[] } = { enabled: true, seen: [] }

export function setMockTips(tips: { enabled: boolean; seen: Tip[] }) {
  mockTips = tips
}
