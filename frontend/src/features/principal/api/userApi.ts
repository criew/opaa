import type { UserSummary } from '@/shared/api/types'
import { apiClient as client, apiRequest } from '@/shared/api/api'

// The pickers' user search, open to every organization member. The backend requires `query`
// (min. 2 characters) and caps the result; a blank query yields an empty list.
export async function getUserSummaries(query: string): Promise<UserSummary[]> {
  return apiRequest(() => client.get<UserSummary[]>('/v1/users', { params: { query } }))
}
