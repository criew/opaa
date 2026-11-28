import type {
  IndexingRunListResponse,
  IndexingStatusResponse,
  IndexingRunMode,
  PushSecretResponse,
  TextRecognitionBlockListResponse,
} from '@/shared/api/types'
import { apiClient as client, apiRequest } from '@/shared/api/api'

// the trigger reduces to "index this library" - sourceType and every typed configuration
// field (url/credentials) now live on the library itself (ADR-0018) and are no
// longer sent from the frontend.
/**
 * Starts a run; `runMode` (ADR-0023, Entscheidung 4) is optional - without it the backend picks
 * the library's own default (the only mode of a one-mode source type, or for Confluence the mode
 * its sync state calls for).
 */
export async function triggerIndexing(
  libraryId: string,
  runMode?: IndexingRunMode,
): Promise<IndexingStatusResponse> {
  return apiRequest(() =>
    client.post<IndexingStatusResponse>(
      `/v1/libraries/${libraryId}/indexing`,
      undefined,
      runMode ? { params: { runMode } } : undefined,
    ),
  )
}

/**
 * generates or rotates the push secret of a library whose connector offers a push intake
 * (ADR-0038). The secret is returned exactly once, together with the path the source notifies -
 * the caller shows it, the API never returns it again.
 */
export async function generatePushSecret(libraryId: string): Promise<PushSecretResponse> {
  return apiRequest(() => client.post<PushSecretResponse>(`/v1/libraries/${libraryId}/push-secret`))
}

/** removes the push secret - the library's push intake rejects every call from now on. */
export async function removePushSecret(libraryId: string): Promise<void> {
  await apiRequest(() => client.delete(`/v1/libraries/${libraryId}/push-secret`))
}

export async function getIndexingStatus(libraryId: string): Promise<IndexingStatusResponse> {
  return apiRequest(() =>
    client.get<IndexingStatusResponse>(`/v1/libraries/${libraryId}/indexing/status`),
  )
}

// the last 10 runs for a library, each with its own protocol of skipped/rejected items and
// errors - distinct from getIndexingStatus above, which only ever names the single current/most
// recent run.
export async function getIndexingRuns(libraryId: string): Promise<IndexingRunListResponse> {
  return apiRequest(() =>
    client.get<IndexingRunListResponse>(`/v1/libraries/${libraryId}/indexing/runs`),
  )
}

/** The scans of a library whose text recognition is locked, with the reason (ADR-0069). */
export async function getTextRecognitionBlocks(
  libraryId: string,
): Promise<TextRecognitionBlockListResponse> {
  return apiRequest(() =>
    client.get<TextRecognitionBlockListResponse>(
      `/v1/libraries/${libraryId}/text-recognition/blocks`,
    ),
  )
}

/** Releases the lock of one scan; the next run or catch-up sends it to the service again. */
export async function releaseTextRecognitionBlock(
  libraryId: string,
  documentId: string,
): Promise<void> {
  await apiRequest(() =>
    client.delete(`/v1/libraries/${libraryId}/text-recognition/blocks/${documentId}`),
  )
}
