import type {
  ConnectionAuthMethod,
  ConnectionOwnership,
  ConnectionProfileResponse,
  ProfileDefaultKey,
  SourceTypeSignIn,
} from '@/shared/api/types'
import { OWNERSHIP_LABELS } from './connectionProfileLabels'

export const WITH_REGISTRATION: ConnectionAuthMethod[] = [
  'OAUTH',
  'CLIENT_CREDENTIALS',
  'SERVICE_ACCOUNT_KEY',
]
export const WITH_SCOPES: ConnectionAuthMethod[] = ['OAUTH', 'CLIENT_CREDENTIALS']

export interface Draft {
  name: string
  serverUrl: string
  authMethod: ConnectionAuthMethod | ''
  ownership: ConnectionOwnership
  clientId: string
  tenant: string
  scopes: string
  authorizationEndpoint: string
  tokenEndpoint: string
  revocationEndpoint: string
  clientSecretExpiresOn: string
  /** One entry per declared profile default; an empty string sets nothing. */
  defaults: Record<string, string>
}

export function draftFrom(profile: ConnectionProfileResponse | null): Draft {
  return {
    name: profile?.name ?? '',
    serverUrl: profile?.serverUrl ?? '',
    authMethod: profile?.authMethod ?? '',
    ownership: profile?.ownership ?? 'LIBRARY',
    clientId: profile?.clientId ?? '',
    tenant: profile?.tenant ?? '',
    scopes: profile?.scopes ?? '',
    authorizationEndpoint: profile?.authorizationEndpoint ?? '',
    tokenEndpoint: profile?.tokenEndpoint ?? '',
    revocationEndpoint: profile?.revocationEndpoint ?? '',
    clientSecretExpiresOn: profile?.clientSecretExpiresOn ?? '',
    defaults: Object.fromEntries(
      Object.entries(profile?.connectorSettings ?? {}).map(([key, value]) => [
        key,
        value === null || value === undefined ? '' : String(value),
      ]),
    ),
  }
}

export function blankToNull(value: string): string | null {
  const trimmed = value.trim()
  return trimmed === '' ? null : trimmed
}

/** The declared defaults the draft sets, typed by kind; `null` when it sets none. */
export function connectorDefaults(
  keys: ProfileDefaultKey[],
  values: Record<string, string>,
): Record<string, string | boolean> | null {
  const result: Record<string, string | boolean> = {}
  for (const key of keys) {
    const value = (values[key.key] ?? '').trim()
    if (value === '') continue
    result[key.key] = key.kind === 'BOOLEAN' ? value === 'true' : value
  }
  return Object.keys(result).length === 0 ? null : result
}

/** The ownerships a profile choosing `signIn` may take; all of them while it is unknown. */
export function ownershipsFor(signIn: SourceTypeSignIn | undefined): ConnectionOwnership[] {
  if (!signIn) return Object.keys(OWNERSHIP_LABELS) as ConnectionOwnership[]
  const allowed: ConnectionOwnership[] = [...signIn.ownerships]
  if (allowed.includes('LIBRARY') && allowed.includes('PERSON')) allowed.push('BOTH')
  return allowed
}

export function addressHint(schemes: string[]): string {
  return `Beginnt mit ${schemes.map((scheme) => `${scheme}://`).join(' oder ')}. Das einzige Ziel der Zugangsdaten. Eine Änderung verwirft alle Geheimnisse des Zugangs.`
}

/** The endpoint fields a sign-in leaves to the profile, in the order of the form. */
export const ENDPOINT_FIELDS = [
  {
    key: 'authorizationEndpoint',
    flag: 'authorization',
    label: 'Autorisierungs-Endpunkt',
    hint: 'Wohin opaa die Person zur Zustimmung schickt.',
  },
  {
    key: 'tokenEndpoint',
    flag: 'token',
    label: 'Token-Endpunkt',
    hint: 'Wo opaa Code und Refresh-Token gegen ein Zugriffstoken tauscht.',
  },
  {
    key: 'revocationEndpoint',
    flag: 'revocation',
    label: 'Widerrufs-Endpunkt',
    hint: 'Wo opaa ein Token beim Trennen widerruft (RFC 7009).',
  },
] as const

/**
 * Why an entered endpoint cannot be saved; `null` while it can (or is still empty). The server
 * takes only https:// for every endpoint a profile names.
 */
export function endpointError(
  field: (typeof ENDPOINT_FIELDS)[number],
  value: string,
): string | null {
  const entered = value.trim()
  if (entered === '' || /^https:\/\//i.test(entered)) return null
  return field.key === 'authorizationEndpoint'
    ? `Der ${field.label} muss mit https:// beginnen: Dort meldet sich die Person an, und über http:// ließe sich die Seite unterwegs austauschen.`
    : `Der ${field.label} muss mit https:// beginnen: Er erhält Tokens und das Client-Secret, die über http:// unverschlüsselt übertragen würden.`
}

/** The endpoints the client secret is sent to: a stored one never follows them to a new address. */
export const SECRET_ENDPOINTS = ['tokenEndpoint', 'revocationEndpoint'] as const

export const SECRET_ENDPOINT_LABELS = {
  tokenEndpoint: 'Token-Endpunkt',
  revocationEndpoint: 'Widerrufs-Endpunkt',
} as const

/** Why the stored secret is not kept: the endpoints that move. */
export function secretHint(moved: ReadonlyArray<(typeof SECRET_ENDPOINTS)[number]>): string {
  const named = `Der ${moved.map((key) => SECRET_ENDPOINT_LABELS[key]).join(' und der ')}`
  return `${named} ${moved.length > 1 ? 'ändern' : 'ändert'} sich. Das hinterlegte Secret wird nicht an eine neue Adresse gesendet: Bitte das Secret für den neuen Endpunkt eingeben.`
}
