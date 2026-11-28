import type {
  PrivateStorageQuotaResponse,
  PrivateStorageSummaryResponse,
  PrivateStorageUsageResponse,
} from '@/shared/api/types'
import { apiClient as client, apiRequest } from '@/shared/api/api'

/** The caller's own use across all her private libraries and the limit in force (0 = unlimited). */
export async function getMyPrivateStorage(): Promise<PrivateStorageUsageResponse> {
  return apiRequest(() => client.get<PrivateStorageUsageResponse>('/v1/me/private-storage'))
}

const QUOTA = '/v1/admin/private-libraries/quota'

/** The house-wide limit across all private libraries of a person (system administration only). */
export async function getPrivateStorageQuota(): Promise<PrivateStorageQuotaResponse> {
  return apiRequest(() => client.get<PrivateStorageQuotaResponse>(QUOTA))
}

/** Sets the limit in bytes; `0` is unlimited, `null` returns to the factory default. */
export async function updatePrivateStorageQuota(
  quotaBytes: number | null,
): Promise<PrivateStorageQuotaResponse> {
  return apiRequest(() => client.put<PrivateStorageQuotaResponse>(QUOTA, { quotaBytes }))
}

/** The masked sums over the organization's private libraries (system administration only). */
export async function getPrivateStorageSummary(): Promise<PrivateStorageSummaryResponse> {
  return apiRequest(() =>
    client.get<PrivateStorageSummaryResponse>('/v1/admin/private-libraries/summary'),
  )
}
