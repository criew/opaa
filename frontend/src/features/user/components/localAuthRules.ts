import type { LocalAuthSettingsResponse, LocalAuthSettingsUpdateRequest } from '@/shared/api/types'

export const DOMAIN_REQUIRED_HINT =
  'Tragen Sie zuerst mindestens eine Adress-Domäne ein – ohne Domänenliste kann sich niemand registrieren.'

export interface RulesDraft {
  domains: string
  passwordMinLength: string
  defaultExpiryDays: string
  inactiveDays: string
  invitationTokenTtlHours: string
  resetTokenTtlMinutes: string
  /** `null` while the factory default applies. */
  lockoutMaxAttempts: string | null
  /** `null` while the factory default applies. */
  lockoutDurationMinutes: string | null
}

function storedText(value: number | null | undefined): string | null {
  return value === null || value === undefined ? null : String(value)
}

export function draftOf(settings: LocalAuthSettingsResponse): RulesDraft {
  return {
    domains: settings.selfRegistrationAllowedDomains.join(', '),
    passwordMinLength: String(settings.passwordMinLength),
    defaultExpiryDays: String(settings.defaultExpiryDays),
    inactiveDays: String(settings.inactiveDays),
    invitationTokenTtlHours: String(settings.invitationTokenTtlHours),
    resetTokenTtlMinutes: String(settings.resetTokenTtlMinutes),
    lockoutMaxAttempts: storedText(settings.storedLockoutMaxAttempts),
    lockoutDurationMinutes: storedText(settings.storedLockoutDurationMinutes),
  }
}

export function parseDomains(value: string): string[] {
  return value
    .split(/[,\s;]+/)
    .map((entry) => entry.trim().toLowerCase())
    .filter((entry) => entry !== '')
}

/** The complete PUT body; the endpoint replaces the settings, so every value travels along. */
export function requestOf(
  settings: LocalAuthSettingsResponse,
  draft: RulesDraft,
  overrides: Partial<LocalAuthSettingsUpdateRequest> = {},
): LocalAuthSettingsUpdateRequest {
  return {
    enabled: settings.enabled,
    selfRegistrationEnabled: settings.selfRegistrationEnabled,
    selfRegistrationAllowedDomains: parseDomains(draft.domains),
    passwordResetEnabled: settings.passwordResetEnabled,
    passwordMinLength: Number(draft.passwordMinLength),
    invitationTokenTtlHours: Number(draft.invitationTokenTtlHours),
    resetTokenTtlMinutes: Number(draft.resetTokenTtlMinutes),
    defaultExpiryDays: Number(draft.defaultExpiryDays),
    inactiveDays: Number(draft.inactiveDays),
    lockoutMaxAttempts: draft.lockoutMaxAttempts === null ? null : Number(draft.lockoutMaxAttempts),
    lockoutDurationMinutes:
      draft.lockoutDurationMinutes === null ? null : Number(draft.lockoutDurationMinutes),
    ...overrides,
  }
}

/** Whether the operation left the limits at the factory default: nothing looser can be set. */
export function limitsAreFactoryOnly(settings: LocalAuthSettingsResponse): boolean {
  return (
    settings.lockoutMaxAttemptsLimit <= settings.defaultLockoutMaxAttempts ||
    settings.minLockoutDurationMinutes >= settings.defaultLockoutDurationMinutes
  )
}

/** Why a switched-on flow is still not reachable; does not change the stored value. */
export function ineffectiveReason(
  settings: LocalAuthSettingsResponse,
  domains?: string[],
): string | null {
  if (!settings.publicBaseUrlConfigured) {
    return 'Derzeit nicht erreichbar: ohne OPAA_PUBLIC_BASE_URL meldet das Backend den Fluss als abgeschaltet.'
  }
  if (!settings.enabled) {
    return 'Derzeit nicht erreichbar, weil die lokale Anmeldung abgeschaltet ist.'
  }
  if (domains && domains.length === 0) {
    return 'Derzeit nicht erreichbar, weil keine Adress-Domäne eingetragen ist.'
  }
  return null
}
