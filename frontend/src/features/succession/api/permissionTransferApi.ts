import type {
  GroupEffectsResponse,
  PermissionTransferPreviewRequest,
  PermissionTransferPreviewResponse,
  PermissionTransferRequest,
  PermissionTransferResponse,
} from '@/shared/api/types'
import { apiClient, apiRequest } from '@/shared/api/api'

/**
 * The transfer of effects (ADR-0036 Entscheidung 10). The preview is mandatory: the
 * execution requires its `previewId` and an explicit confirmation.
 */
export async function previewPermissionTransfer(
  request: PermissionTransferPreviewRequest,
): Promise<PermissionTransferPreviewResponse> {
  return apiRequest(() =>
    apiClient.post<PermissionTransferPreviewResponse>('/v1/permission-transfers/preview', request),
  )
}

export async function executePermissionTransfer(
  request: PermissionTransferRequest,
): Promise<PermissionTransferResponse> {
  return apiRequest(() =>
    apiClient.post<PermissionTransferResponse>('/v1/permission-transfers', request),
  )
}

/**
 * „Wo wirkt diese Gruppe": with `providerId` a provider's worklist, with
 * `groupIds` exactly the rows a list shows — without either, every group of the organization.
 */
export async function getGroupEffects(options?: {
  providerId?: string
  groupIds?: string[]
}): Promise<GroupEffectsResponse[]> {
  return apiRequest(() =>
    apiClient.get<GroupEffectsResponse[]>('/v1/admin/groups/effects', {
      params: {
        ...(options?.providerId ? { providerId: options.providerId } : {}),
        ...(options?.groupIds?.length ? { groupId: options.groupIds } : {}),
      },
      // A repeated parameter instead of comma or bracket form: `groupId=a&groupId=b` is what
      // Spring passes to a list binding.
      paramsSerializer: { indexes: null },
    }),
  )
}
