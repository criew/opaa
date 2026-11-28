import type { MetadataFilterOptionsResponse, SearchAvailabilityResponse } from '@/shared/api/types'
import { apiClient as client, apiRequest, normalizeError } from '@/shared/api/api'

/**
 * Fill level and offered values of the filterable core fields in the caller's search scope,
 * resolved like the query: chatId, else the new chat's space with useKnowledge/libraryIds.
 */
export async function getMetadataFilterOptions(params: {
  chatId?: string | null
  spaceId?: string | null
  useKnowledge: boolean
  libraryIds?: string[]
}): Promise<MetadataFilterOptionsResponse> {
  try {
    const searchParams = new URLSearchParams()
    if (params.chatId) searchParams.set('chatId', params.chatId)
    if (params.spaceId) searchParams.set('spaceId', params.spaceId)
    searchParams.set('useKnowledge', String(params.useKnowledge))
    for (const libraryId of params.libraryIds ?? []) {
      searchParams.append('libraryIds', libraryId)
    }
    const { data } = await client.get<MetadataFilterOptionsResponse>(
      `/v1/search/metadata-filter-options?${searchParams.toString()}`,
    )
    return data
  } catch (err) {
    normalizeError(err)
  }
}

/** whether the vector search answers right now; the chat shows a hint while it does not. */
export async function getSearchAvailability(): Promise<SearchAvailabilityResponse> {
  return apiRequest(() => client.get<SearchAvailabilityResponse>('/v1/search/availability'))
}
