import type {
  IndexingRunListResponse,
  IndexingStatusResponse,
  IndexingRunMode,
  PushSecretResponse,
  TextRecognitionBlockListResponse,
} from '@/shared/api/types'
import { apiClient as client, apiRequest } from '@/shared/api/api'

/**
 * Starts a run; without `runMode` (ADR-0023, Entscheidung 4) the backend picks the library's
 * default. Source and configuration live on the library (ADR-0018).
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
 * Generates or rotates the push secret of a library with a push intake (ADR-0038); returned exactly
 * once, with the path the source notifies.
 */
export async function generatePushSecret(libraryId: string): Promise<PushSecretResponse> {
  return apiRequest(() => client.post<PushSecretResponse>(`/v1/libraries/${libraryId}/push-secret`))
}

/** Removes the push secret; the library's push intake rejects every call from now on. */
export async function removePushSecret(libraryId: string): Promise<void> {
  await apiRequest(() => client.delete(`/v1/libraries/${libraryId}/push-secret`))
}

export async function getIndexingStatus(libraryId: string): Promise<IndexingStatusResponse> {
  return apiRequest(() =>
    client.get<IndexingStatusResponse>(`/v1/libraries/${libraryId}/indexing/status`),
  )
}

// The last 10 runs of a library, each with its protocol; getIndexingStatus names only the current.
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
