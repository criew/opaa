import type { LibraryDiagnosticsLockResponse } from '@/shared/api/types'
import { apiClient as client, apiRequest } from '@/shared/api/api'

export async function updateLibraryDiagnosticsLock(
  libraryId: string,
  locked: boolean,
): Promise<LibraryDiagnosticsLockResponse> {
  return apiRequest(() =>
    client.put<LibraryDiagnosticsLockResponse>(`/v1/libraries/${libraryId}/diagnostics-lock`, {
      locked,
    }),
  )
}
