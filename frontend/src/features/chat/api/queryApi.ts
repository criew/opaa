import type { QueryRequest, QueryResponse, MetadataFilter } from '@/shared/api/types'
import { apiClient as client, normalizeError } from '@/shared/api/api'

export async function sendQuery(
  question: string,
  chatId?: string,
  useKnowledge = true,
  libraryIds?: string[],
  metadataFilter?: MetadataFilter | null,
  usedPromptId?: string,
  attachmentIds?: string[],
  agentId?: string,
): Promise<QueryResponse> {
  try {
    const request = queryRequest(
      question,
      chatId,
      useKnowledge,
      libraryIds,
      metadataFilter,
      usedPromptId,
      attachmentIds,
      agentId,
    )
    const { data } = await client.post<QueryResponse>('/v1/query', request)
    return data
  } catch (err) {
    normalizeError(err)
  }
}

/**
 * The body of a question. libraryIds is only sent when useKnowledge is false. For a chat of the
 * caller the server uses the chat's own settings, so metadataFilter is only sent for an ephemeral
 * query. agentId replaces the search scope.
 */
export function queryRequest(
  question: string,
  chatId?: string,
  useKnowledge = true,
  libraryIds?: string[],
  metadataFilter?: MetadataFilter | null,
  usedPromptId?: string,
  attachmentIds?: string[],
  agentId?: string,
): QueryRequest {
  return {
    question,
    chatId,
    useKnowledge,
    ...(useKnowledge ? {} : { libraryIds }),
    ...(metadataFilter && !isEmptyMetadataFilter(metadataFilter) ? { metadataFilter } : {}),
    ...(usedPromptId ? { usedPromptId } : {}),
    ...(attachmentIds && attachmentIds.length > 0 ? { attachmentIds } : {}),
    ...(agentId ? { agentId } : {}),
  }
}

/** a filter without any condition - what the backend treats as "no filter". */
export function isEmptyMetadataFilter(filter: MetadataFilter | null | undefined): boolean {
  if (!filter) return true
  return (
    (filter.documentTypes ?? []).length === 0 &&
    !filter.documentDateFrom &&
    !filter.documentDateTo &&
    (filter.libraryFields ?? []).length === 0 &&
    (filter.formatFields ?? []).length === 0
  )
}
