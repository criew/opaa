import type {
  SuccessionKind,
  SuccessionListResponse,
  SuccessionSettingsRequest,
  SuccessionSettingsResponse,
} from '@/shared/api/types'
import { apiClient, apiRequest } from '@/shared/api/api'

/**
 * The life cycle's operations list (ADR-0036 Entscheidung 6). The order is fixed
 * (oldest entry first), and there is deliberately no parameter for the previous owner or
 * the acting person — neither here nor in the interface.
 */
export async function getSuccessionEntries(
  kind: SuccessionKind,
  page: number,
  size: number,
): Promise<SuccessionListResponse> {
  return apiRequest(() =>
    apiClient.get<SuccessionListResponse>('/v1/admin/succession', {
      params: { kind, page, size },
    }),
  )
}

/** From which age an entry is highlighted, with factory default and bounds. */
export async function getSuccessionSettings(): Promise<SuccessionSettingsResponse> {
  return apiRequest(() =>
    apiClient.get<SuccessionSettingsResponse>('/v1/admin/succession/settings'),
  )
}

/**
 * Sets the aging threshold in months and the days until an agent or a template without a
 * responsible unit is locked; `null` returns a value to its factory default.
 */
export async function updateSuccessionSettings(
  body: SuccessionSettingsRequest,
): Promise<SuccessionSettingsResponse> {
  return apiRequest(() =>
    apiClient.put<SuccessionSettingsResponse>('/v1/admin/succession/settings', body),
  )
}
