import type {
  Capability,
  CapabilityGrantRequest,
  CapabilityGrantResponse,
  CapabilityOverviewResponse,
} from '@/shared/api/types'
import { apiClient, apiRequest } from '@/shared/api/api'

/**
 * The installation's creation rights (ADR-0036, Entscheidung 5). The overview returns per right
 * a plain-text line and the entitled subjects — also for rights nobody holds.
 */
export async function getCapabilityOverview(): Promise<CapabilityOverviewResponse[]> {
  return apiRequest(() => apiClient.get<CapabilityOverviewResponse[]>('/v1/admin/capabilities'))
}

export async function grantCapability(
  capability: Capability,
  request: CapabilityGrantRequest,
): Promise<CapabilityGrantResponse> {
  return apiRequest(() =>
    apiClient.post<CapabilityGrantResponse>(`/v1/admin/capabilities/${capability}/grants`, request),
  )
}

export async function revokeCapability(capability: Capability, grantId: string): Promise<void> {
  await apiRequest(() => apiClient.delete(`/v1/admin/capabilities/${capability}/grants/${grantId}`))
}
