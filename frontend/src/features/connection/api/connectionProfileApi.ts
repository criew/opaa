import type {
  ConnectionProfileCreateRequest,
  ConnectionProfileImpactResponse,
  ConnectionProfileOption,
  ConnectionProfileResponse,
  ConnectionProfileSignInTestResponse,
  ConnectionProfileUpdateRequest,
  ConnectionRedirectResponse,
  ConnectorProfileRequirementRequest,
  ConnectorProfileRequirementResponse,
  ConnectorTypeStateResponse,
  DormantSourceConnection,
} from '@/shared/api/types'
import { apiClient as client, apiRequest, normalizeError } from '@/shared/api/api'
import { apiErrorCode } from '@/shared/api/apiErrorDetails'

const ADMIN = '/v1/admin/connection-profiles'

/** The code of a change that would discard secrets and needs a confirmation first. */
export const CONFIRMATION_REQUIRED = 'CONNECTION_PROFILE_CONFIRMATION_REQUIRED'

/** Whether `err` is the refusal of a change that discards secrets without confirmation. */
export function needsConfirmation(err: unknown): boolean {
  return apiErrorCode(err) === CONFIRMATION_REQUIRED
}

/** The code of a change the connector refuses for at least one library on the profile. */
export const CHANGE_REJECTED = 'CONNECTION_PROFILE_CHANGE_REJECTED'

/** Whether `err` is the refusal of a change by the connector of a library on the profile. */
export function changeRejected(err: unknown): boolean {
  return apiErrorCode(err) === CHANGE_REJECTED
}

// Connection profiles ("Zugänge") - SYSTEM_ADMIN only. The client secret is write-only:
// a response carries clientSecretSet, never the value.
export async function listConnectionProfiles(): Promise<ConnectionProfileResponse[]> {
  return apiRequest(() => client.get<ConnectionProfileResponse[]>(ADMIN))
}

export async function createConnectionProfile(
  request: ConnectionProfileCreateRequest,
): Promise<ConnectionProfileResponse> {
  return apiRequest(() => client.post<ConnectionProfileResponse>(ADMIN, request))
}

export async function updateConnectionProfile(
  profileId: string,
  request: ConnectionProfileUpdateRequest,
): Promise<ConnectionProfileResponse> {
  return apiRequest(() => client.put<ConnectionProfileResponse>(`${ADMIN}/${profileId}`, request))
}

export async function deleteConnectionProfile(profileId: string): Promise<void> {
  await apiRequest(() => client.delete(`${ADMIN}/${profileId}`))
}

export async function getConnectionProfileImpact(
  profileId: string,
): Promise<ConnectionProfileImpactResponse> {
  return apiRequest(() =>
    client.get<ConnectionProfileImpactResponse>(`${ADMIN}/${profileId}/impact`),
  )
}

/**
 * What `request` - the body of an update - would do to the libraries on the profile, changing
 * nothing: the counts and every library whose connector refuses the change.
 */
export async function previewConnectionProfileChange(
  profileId: string,
  request: ConnectionProfileUpdateRequest,
): Promise<ConnectionProfileImpactResponse> {
  return apiRequest(() =>
    client.post<ConnectionProfileImpactResponse>(`${ADMIN}/${profileId}/impact`, request),
  )
}

export async function disconnectAllConnections(
  profileId: string,
): Promise<ConnectionProfileImpactResponse> {
  return apiRequest(() =>
    client.post<ConnectionProfileImpactResponse>(`${ADMIN}/${profileId}/disconnect-all`),
  )
}

/**
 * Signs in once with the profile's own registration (client credentials, service account key);
 * success lifts a rejection of the provider, a rejection sets it.
 */
/** The redirect URI the server names to every OAuth provider; `null` without a public address. */
export async function getConnectionRedirectUri(): Promise<string | null> {
  try {
    const { data } = await client.get<ConnectionRedirectResponse>(`${ADMIN}/oauth-redirect`)
    return data.redirectUri ?? null
  } catch (err) {
    normalizeError(err)
  }
}

/** The shared libraries whose own source connection rests; never a private one. */
export async function listDormantSourceConnections(): Promise<DormantSourceConnection[]> {
  return apiRequest(() =>
    client.get<DormantSourceConnection[]>('/v1/admin/source-connections/dormant'),
  )
}

export async function testConnectionProfileSignIn(
  profileId: string,
): Promise<ConnectionProfileSignInTestResponse> {
  return apiRequest(() =>
    client.post<ConnectionProfileSignInTestResponse>(`${ADMIN}/${profileId}/test-sign-in`),
  )
}

/** Locks or unlocks a profile: no new library, no run; the content stays searchable. */
export async function lockConnectionProfile(
  profileId: string,
  locked: boolean,
): Promise<ConnectionProfileResponse> {
  return apiRequest(() =>
    client.put<ConnectionProfileResponse>(`${ADMIN}/${profileId}/lock`, {
      locked,
    }),
  )
}

/** Every connector type that reaches a source, with its lock. */
export async function listConnectorTypeStates(): Promise<ConnectorTypeStateResponse[]> {
  return apiRequest(() => client.get<ConnectorTypeStateResponse[]>('/v1/admin/connector-types'))
}

/** Locks or unlocks a connector type, for every library of it. */
export async function lockConnectorType(
  sourceType: string,
  locked: boolean,
): Promise<ConnectorTypeStateResponse> {
  return apiRequest(() =>
    client.put<ConnectorTypeStateResponse>(`/v1/admin/connector-types/${sourceType}/lock`, {
      locked,
    }),
  )
}

/**
 * The profiles a library of `sourceType` may be connected through - only the profiles the caller
 * may use now: released to her and neither the profile nor its type locked. With `libraryId` the
 * managers of that library may ask without the right to create a library.
 */
export async function listConnectionProfileOptions(
  sourceType: string,
  libraryId?: string,
): Promise<ConnectionProfileOption[]> {
  return apiRequest(() =>
    client.get<ConnectionProfileOption[]>('/v1/connection-profiles', {
      params: libraryId ? { sourceType, libraryId } : { sourceType },
    }),
  )
}

/** Whether the type may be made usable only through profiles, and whom switching it on affects. */
export async function getConnectorProfileRequirement(
  sourceType: string,
): Promise<ConnectorProfileRequirementResponse> {
  return apiRequest(() =>
    client.get<ConnectorProfileRequirementResponse>(
      `/v1/admin/connector-types/${sourceType}/profile-requirement`,
    ),
  )
}

/**
 * Switches "Nur über Zugänge" on (with the choice for the libraries with their own address) or
 * off (without one); sent again while on, it changes that choice.
 */
export async function setConnectorProfileRequirement(
  sourceType: string,
  request: ConnectorProfileRequirementRequest,
): Promise<ConnectorTypeStateResponse> {
  return apiRequest(() =>
    client.put<ConnectorTypeStateResponse>(
      `/v1/admin/connector-types/${sourceType}/profile-requirement`,
      request,
    ),
  )
}
