import type {
  LocalAuthSettingsResponse,
  LocalAuthSettingsUpdateRequest,
  LocalUserChatCleanupHoldApproval,
  LocalUserChatCleanupHoldRequest,
  LocalUserChatCleanupResponse,
  LocalUserCreateRequest,
  LocalUserCreatedResponse,
  LocalUserGeneratedPasswordResponse,
  LocalUserHandoverResponse,
  LocalUserPasswordResetResponse,
  LocalUserResponse,
  LocalUserSummaryResponse,
  LocalUserUpdateRequest,
} from '@/shared/api/types'
import { apiClient, apiRequest } from '@/shared/api/api'

/** Rows per page; the backend refuses more than 50 (ADR-0033, Entscheidung 11). */
export const LOCAL_USER_PAGE_SIZE = 25

export async function getLocalUserSummary(): Promise<LocalUserSummaryResponse> {
  return apiRequest(() => apiClient.get<LocalUserSummaryResponse>('/v1/admin/local-users/summary'))
}

export async function createLocalUser(
  request: LocalUserCreateRequest,
): Promise<LocalUserCreatedResponse> {
  return apiRequest(() =>
    apiClient.post<LocalUserCreatedResponse>('/v1/admin/local-users', request),
  )
}

export async function updateLocalUser(
  id: string,
  request: LocalUserUpdateRequest,
): Promise<LocalUserResponse> {
  return apiRequest(() =>
    apiClient.patch<LocalUserResponse>(`/v1/admin/local-users/${id}`, request),
  )
}

export async function deleteLocalUser(id: string): Promise<void> {
  await apiRequest(() => apiClient.delete(`/v1/admin/local-users/${id}`))
}

/** `reason` is a sentence for the person, quoted in the mail and never in the audit trail. */
export async function lockLocalUser(
  id: string,
  reason?: string | null,
): Promise<LocalUserResponse> {
  return apiRequest(() =>
    apiClient.post<LocalUserResponse>(`/v1/admin/local-users/${id}/lock`, {
      reason: reason?.trim() ? reason.trim() : null,
    }),
  )
}

export async function unlockLocalUser(id: string): Promise<LocalUserResponse> {
  return apiRequest(() => apiClient.post<LocalUserResponse>(`/v1/admin/local-users/${id}/unlock`))
}

/**
 * When the chats of the account are deleted after a lock by the administration. Asked per account
 * only: the date is deliberately no column, filter or export of the list.
 */
export async function getLocalUserChatCleanup(id: string): Promise<LocalUserChatCleanupResponse> {
  return apiRequest(() =>
    apiClient.get<LocalUserChatCleanupResponse>(`/v1/admin/local-users/${id}/chat-cleanup`),
  )
}

/** Files a request to hold the deletion, or to extend a running hold; a second admin approves. */
export async function requestLocalUserChatCleanupHold(
  id: string,
  request: LocalUserChatCleanupHoldRequest,
): Promise<LocalUserChatCleanupResponse> {
  return apiRequest(() =>
    apiClient.post<LocalUserChatCleanupResponse>(
      `/v1/admin/local-users/${id}/chat-cleanup/hold-request`,
      request,
    ),
  )
}

/**
 * Approves the pending request the caller saw, named by its `requestedAt`; the backend refuses the
 * requesting administrator, and a request replaced or expired in between with 409.
 */
export async function approveLocalUserChatCleanupHold(
  id: string,
  requestedAt: string,
): Promise<LocalUserChatCleanupResponse> {
  const approval: LocalUserChatCleanupHoldApproval = { requestedAt }
  return apiRequest(() =>
    apiClient.post<LocalUserChatCleanupResponse>(
      `/v1/admin/local-users/${id}/chat-cleanup/hold-request/approve`,
      approval,
    ),
  )
}

/** Rejects the pending request, or withdraws it when the caller filed it. */
export async function rejectLocalUserChatCleanupHold(
  id: string,
): Promise<LocalUserChatCleanupResponse> {
  return apiRequest(() =>
    apiClient.delete<LocalUserChatCleanupResponse>(
      `/v1/admin/local-users/${id}/chat-cleanup/hold-request`,
    ),
  )
}

export async function resumeLocalUserChatCleanup(
  id: string,
): Promise<LocalUserChatCleanupResponse> {
  return apiRequest(() =>
    apiClient.delete<LocalUserChatCleanupResponse>(`/v1/admin/local-users/${id}/chat-cleanup/hold`),
  )
}

export async function requestLocalUserPasswordReset(
  id: string,
): Promise<LocalUserPasswordResetResponse> {
  return apiRequest(() =>
    apiClient.post<LocalUserPasswordResetResponse>(`/v1/admin/local-users/${id}/password-reset`),
  )
}

/**
 * Starts the handover of a local account to a provider identity (ADR-0033, Entscheidung 12). The
 * administration names the provider and the reason and nothing else - the identity comes from the
 * person's own provider token when they redeem the link.
 */
export async function requestLocalUserHandover(
  id: string,
  providerId: string,
  reason: string,
): Promise<LocalUserHandoverResponse> {
  return apiRequest(() =>
    apiClient.post<LocalUserHandoverResponse>(`/v1/admin/local-users/${id}/handover`, {
      providerId,
      reason: reason.trim(),
    }),
  )
}

export async function generateLocalUserPassword(
  id: string,
): Promise<LocalUserGeneratedPasswordResponse> {
  return apiRequest(() =>
    apiClient.post<LocalUserGeneratedPasswordResponse>(`/v1/admin/local-users/${id}/password`),
  )
}

export async function getLocalAuthSettings(): Promise<LocalAuthSettingsResponse> {
  return apiRequest(() => apiClient.get<LocalAuthSettingsResponse>('/v1/admin/local-auth-settings'))
}

/**
 * Replaces the settings of the local account management. `enabled` is the switch itself; the
 * answer to a PUT that switched it off names how many accounts lost a session
 * (`revokedSessions`).
 */
export async function updateLocalAuthSettings(
  request: LocalAuthSettingsUpdateRequest,
): Promise<LocalAuthSettingsResponse> {
  return apiRequest(() =>
    apiClient.put<LocalAuthSettingsResponse>('/v1/admin/local-auth-settings', request),
  )
}
