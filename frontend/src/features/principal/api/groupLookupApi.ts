import type { GroupListResponse, SelectableGroupResponse } from '@/shared/api/types'
import { apiClient as client, apiRequest } from '@/shared/api/api'

/** The calling account's own groups. */
export async function getMyGroups(): Promise<GroupListResponse[]> {
  return apiRequest(() => client.get<GroupListResponse[]>('/v1/me/groups'))
}

/**
 * The groups one may name as recipient of a right: every provider group, an internal one only
 * once shared; a protected group answers only to its complete name. The service enforces this.
 */
export async function searchSelectableGroups(query: string): Promise<SelectableGroupResponse[]> {
  return apiRequest(() =>
    client.get<SelectableGroupResponse[]>('/v1/groups/selectable', {
      params: { query },
    }),
  )
}

/**
 * A group by its identifier, under the search's visibility rule, so origin and provider are
 * known before a right is granted. Whatever cannot be resolved answers „nicht gefunden".
 */
export async function resolveSelectableGroup(groupId: string): Promise<SelectableGroupResponse> {
  return apiRequest(() => client.get<SelectableGroupResponse>(`/v1/groups/selectable/${groupId}`))
}
