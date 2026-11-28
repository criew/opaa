import type {
  DirectoryConnectorRequest,
  DirectoryConnectorResponse,
  DirectoryConnectorTestRequest,
  DirectorySyncPendingPlanResponse,
  DirectorySyncReportResponse,
  DirectorySyncSettingsRequest,
  DirectorySyncSettingsResponse,
  DirectorySyncStatusResponse,
  OidcProviderDirectorySyncRequest,
  OidcProviderResponse,
  OidcProviderTestResponse,
} from '@/shared/api/types'
import { apiClient, apiRequest, normalizeError } from '@/shared/api/api'

/**
 * The directory sync per provider (ADR-0036 Entscheidung 3). Its own file instead of
 * `api.ts`: sync, connector and plan belong together and are needed only by the
 * administration.
 */
export async function getDirectorySyncStatus(): Promise<DirectorySyncStatusResponse[]> {
  return apiRequest(() =>
    apiClient.get<DirectorySyncStatusResponse[]>('/v1/admin/directory-sync/status'),
  )
}

export async function setDirectorySync(
  providerId: string,
  request: OidcProviderDirectorySyncRequest,
): Promise<OidcProviderResponse> {
  return apiRequest(() =>
    apiClient.put<OidcProviderResponse>(
      `/v1/admin/oidc-providers/${providerId}/directory-sync`,
      request,
    ),
  )
}

export async function saveDirectoryConnector(
  providerId: string,
  request: DirectoryConnectorRequest,
): Promise<DirectoryConnectorResponse> {
  return apiRequest(() =>
    apiClient.put<DirectoryConnectorResponse>(
      `/v1/admin/oidc-providers/${providerId}/directory-connector`,
      request,
    ),
  )
}

export async function deleteDirectoryConnector(providerId: string): Promise<void> {
  await apiRequest(() =>
    apiClient.delete(`/v1/admin/oidc-providers/${providerId}/directory-connector`),
  )
}

/** Tries the connection without saving anything; the result is in the body, not in the status. */
export async function testDirectoryConnector(
  providerId: string,
  request: DirectoryConnectorTestRequest,
): Promise<OidcProviderTestResponse> {
  return apiRequest(() =>
    apiClient.post<OidcProviderTestResponse>(
      `/v1/admin/oidc-providers/${providerId}/directory-connector/test`,
      request,
    ),
  )
}

export async function runDirectorySyncDryRun(
  providerId: string,
): Promise<DirectorySyncReportResponse> {
  return apiRequest(() =>
    apiClient.post<DirectorySyncReportResponse>(
      `/v1/admin/oidc-providers/${providerId}/directory-sync/dry-run`,
    ),
  )
}

export async function runDirectorySync(providerId: string): Promise<DirectorySyncReportResponse> {
  return apiRequest(() =>
    apiClient.post<DirectorySyncReportResponse>(
      `/v1/admin/oidc-providers/${providerId}/directory-sync/run`,
    ),
  )
}

/** The provider's pending plan; `null` when none is waiting (404 is the answer here). */
export async function getPendingPlan(
  providerId: string,
): Promise<DirectorySyncPendingPlanResponse | null> {
  try {
    const { data } = await apiClient.get<DirectorySyncPendingPlanResponse>(
      `/v1/admin/oidc-providers/${providerId}/directory-sync/pending-plan`,
    )
    return data
  } catch (err) {
    if (isNotFound(err)) return null
    normalizeError(err)
  }
}

export async function confirmPendingPlan(
  providerId: string,
  planId: string,
  reason: string,
): Promise<DirectorySyncReportResponse> {
  return apiRequest(() =>
    apiClient.post<DirectorySyncReportResponse>(
      `/v1/admin/oidc-providers/${providerId}/directory-sync/pending-plan/${planId}/confirm`,
      { reason },
    ),
  )
}

export async function discardPendingPlan(
  providerId: string,
  planId: string,
  reason: string,
): Promise<void> {
  await apiRequest(() =>
    apiClient.post(
      `/v1/admin/oidc-providers/${providerId}/directory-sync/pending-plan/${planId}/discard`,
      { reason },
    ),
  )
}

function isNotFound(err: unknown): boolean {
  const status = (err as { response?: { status?: number } } | null)?.response?.status
  return status === 404
}

/** The installation-wide plausibility threshold, with factory default and bounds. */
export async function getDirectorySyncSettings(): Promise<DirectorySyncSettingsResponse> {
  return apiRequest(() =>
    apiClient.get<DirectorySyncSettingsResponse>('/v1/admin/directory-sync/settings'),
  )
}

/** Sets the plausibility threshold in percent; `null` returns to the factory default. */
export async function updateDirectorySyncSettings(
  changeThresholdPercent: number | null,
): Promise<DirectorySyncSettingsResponse> {
  try {
    const body: DirectorySyncSettingsRequest = { changeThresholdPercent }
    const { data } = await apiClient.put<DirectorySyncSettingsResponse>(
      '/v1/admin/directory-sync/settings',
      body,
    )
    return data
  } catch (err) {
    normalizeError(err)
  }
}
