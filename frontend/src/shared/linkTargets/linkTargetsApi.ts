import type { LinkTargets } from '../api/types'
import { apiClient as client, apiRequest } from '../api/api'

/** The allowed link targets; readable for every signed-in person, changed by the administration. */
export async function getLinkTargets(): Promise<LinkTargets> {
  return apiRequest(() => client.get<LinkTargets>('/v1/link-targets'))
}
