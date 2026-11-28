import type { LinkTargets } from '@/shared/api/types'
import { apiClient as client, apiRequest } from '@/shared/api/api'

/** Replaces the allowed link targets (system administration only). */
export async function updateLinkTargets(allowedOrigins: string[]): Promise<LinkTargets> {
  return apiRequest(() => client.put<LinkTargets>('/v1/system/link-targets', { allowedOrigins }))
}
