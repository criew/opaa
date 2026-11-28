import type {
  CreatedServiceAccountTokenResponse,
  LibraryServiceAccountConsentListResponse,
  LibraryServiceAccountConsentResponse,
  ServiceAccountChoiceResponse,
  ServiceAccountDetailResponse,
  ServiceAccountRequest,
  ServiceAccountResponse,
} from '@/shared/api/types'
import { apiClient, apiRequest, normalizeError } from '@/shared/api/api'

const ADMIN_PATH = '/v1/admin/service-accounts'

export async function listServiceAccounts(): Promise<ServiceAccountResponse[]> {
  try {
    const { data } = await apiClient.get<{ serviceAccounts: ServiceAccountResponse[] }>(ADMIN_PATH)
    return data.serviceAccounts
  } catch (err) {
    normalizeError(err)
  }
}

export async function getServiceAccount(id: string): Promise<ServiceAccountDetailResponse> {
  return apiRequest(() => apiClient.get<ServiceAccountDetailResponse>(`${ADMIN_PATH}/${id}`))
}

export async function createServiceAccount(
  request: ServiceAccountRequest,
): Promise<ServiceAccountResponse> {
  return apiRequest(() => apiClient.post<ServiceAccountResponse>(ADMIN_PATH, request))
}

export async function updateServiceAccount(
  id: string,
  request: ServiceAccountRequest,
): Promise<ServiceAccountResponse> {
  return apiRequest(() => apiClient.put<ServiceAccountResponse>(`${ADMIN_PATH}/${id}`, request))
}

export async function deactivateServiceAccount(id: string): Promise<ServiceAccountResponse> {
  return apiRequest(() => apiClient.post<ServiceAccountResponse>(`${ADMIN_PATH}/${id}/deactivate`))
}

export async function createServiceAccountToken(
  id: string,
  name: string,
  expiresAt: string,
): Promise<CreatedServiceAccountTokenResponse> {
  return apiRequest(() =>
    apiClient.post<CreatedServiceAccountTokenResponse>(`${ADMIN_PATH}/${id}/tokens`, {
      name,
      expiresAt,
    }),
  )
}

export async function revokeServiceAccountToken(id: string, tokenId: string): Promise<void> {
  await apiRequest(() => apiClient.delete(`${ADMIN_PATH}/${id}/tokens/${tokenId}`))
}

export async function listLibraryServiceAccountConsents(
  libraryId: string,
): Promise<LibraryServiceAccountConsentListResponse> {
  return apiRequest(() =>
    apiClient.get<LibraryServiceAccountConsentListResponse>(
      `/v1/libraries/${libraryId}/service-accounts`,
    ),
  )
}

export async function setLibraryServiceAccountConsent(
  libraryId: string,
  serviceAccountId: string,
  expiresAt: string,
): Promise<LibraryServiceAccountConsentResponse> {
  return apiRequest(() =>
    apiClient.put<LibraryServiceAccountConsentResponse>(
      `/v1/libraries/${libraryId}/service-accounts/${serviceAccountId}`,
      { expiresAt },
    ),
  )
}

export async function revokeLibraryServiceAccountConsent(
  libraryId: string,
  serviceAccountId: string,
): Promise<void> {
  await apiRequest(() =>
    apiClient.delete(`/v1/libraries/${libraryId}/service-accounts/${serviceAccountId}`),
  )
}

export async function listServiceAccountChoices(
  libraryId: string,
): Promise<ServiceAccountChoiceResponse[]> {
  try {
    const { data } = await apiClient.get<{ serviceAccounts: ServiceAccountChoiceResponse[] }>(
      `/v1/libraries/${libraryId}/service-account-choices`,
    )
    return data.serviceAccounts
  } catch (err) {
    normalizeError(err)
  }
}
