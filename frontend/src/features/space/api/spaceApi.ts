import { AxiosError } from 'axios'
import type {
  ChatAutoCleanupPeriods,
  GroupMemberDisclosureResponse,
  SpaceAccessDerivationResponse,
  PermissionSubjectType,
  SpaceAssetAssociationRequest,
  SpaceListResponse,
  SpaceAddMemberRequest,
  SpaceMemberResponse,
  SpaceRequest,
  SpaceRole,
  SpaceResponse,
  SpaceUpdateRequest,
} from '@/shared/api/types'
import { useAuthStore } from '@/shared/session/authStore'
import { apiClient as client, apiRequest, normalizeError } from '@/shared/api/api'

export async function getSpaces(): Promise<SpaceListResponse[]> {
  return apiRequest(() => client.get<SpaceListResponse[]>('/v1/spaces'))
}

export async function getSpace(spaceId: string): Promise<SpaceResponse> {
  return apiRequest(() => client.get<SpaceResponse>(`/v1/spaces/${spaceId}`))
}

// The full member list, restricted to ADMIN, owner and system admins. The expected 403 resolves
// to an empty list; every other failure throws through normalizeError.
export async function listSpaceMembers(spaceId: string): Promise<SpaceMemberResponse[]> {
  try {
    const { data } = await client.get<SpaceMemberResponse[]>(`/v1/spaces/${spaceId}/members`)
    return data
  } catch (err) {
    if (err instanceof AxiosError && err.response?.status === 403) {
      return []
    }
    normalizeError(err)
  }
}

// A member is a person or a group; every membership is addressed by its own id.
export async function addSpaceMember(
  spaceId: string,
  subjectType: PermissionSubjectType,
  subjectId: string,
  role?: SpaceRole,
): Promise<SpaceMemberResponse> {
  return apiRequest(() =>
    client.post<SpaceMemberResponse>(`/v1/spaces/${spaceId}/members`, {
      subjectType,
      subjectId,
      role,
    }),
  )
}

export async function removeSpaceMember(spaceId: string, membershipId: string): Promise<void> {
  await apiRequest(() => client.delete(`/v1/spaces/${spaceId}/members/${membershipId}`))
}

export async function updateSpaceMemberRole(
  spaceId: string,
  membershipId: string,
  role: SpaceRole,
): Promise<SpaceMemberResponse> {
  return apiRequest(() =>
    client.put<SpaceMemberResponse>(`/v1/spaces/${spaceId}/members/${membershipId}/role`, { role }),
  )
}

export async function transferSpaceOwnership(spaceId: string, userId: string): Promise<void> {
  await apiRequest(() => client.post(`/v1/spaces/${spaceId}/transfer-ownership`, { userId }))
}

export async function updateSpaceDetails(
  spaceId: string,
  name: string,
  description: string | null,
  chatAutoCleanup?: boolean,
  /** Left out leaves the instruction unchanged; an empty text removes it. */
  modelInstruction?: string,
): Promise<SpaceResponse> {
  try {
    const body: SpaceUpdateRequest = { name, description, chatAutoCleanup, modelInstruction }
    const { data } = await client.put<SpaceResponse>(`/v1/spaces/${spaceId}`, body)
    return data
  } catch (err) {
    normalizeError(err)
  }
}

export async function createSpace(
  name: string,
  description: string,
  assets?: SpaceAssetAssociationRequest[],
  chatAutoCleanup?: boolean,
  initialMembers: SpaceAddMemberRequest[] = [],
): Promise<SpaceResponse> {
  try {
    const currentUserId = useAuthStore.getState().user?.id ?? null
    const body: SpaceRequest = {
      name,
      description,
      ownerId: currentUserId,
      // Members and assets go in the same call as the space: one that cannot be added rolls
      // the whole creation back, so nothing is left half-created.
      initialMembers,
      // Associated in the same call as the space; each must be readable by the creator, and one
      // that is not rolls the whole creation back.
      assets: assets && assets.length > 0 ? assets : undefined,
      chatAutoCleanup: chatAutoCleanup || undefined,
    }
    const { data } = await client.post<SpaceResponse>('/v1/spaces', body)
    return data
  } catch (err) {
    normalizeError(err)
  }
}

/** The automatic chat cleanup periods as configured by the operator. */
export async function getChatAutoCleanupPeriods(): Promise<ChatAutoCleanupPeriods> {
  return apiRequest(() => client.get<ChatAutoCleanupPeriods>('/v1/spaces/chat-auto-cleanup'))
}

export async function deleteSpace(spaceId: string): Promise<void> {
  await apiRequest(() => client.delete(`/v1/spaces/${spaceId}`))
}

// The way out for a space that cannot be deleted while it contains other people's chats.
export async function archiveSpace(spaceId: string): Promise<SpaceResponse> {
  return apiRequest(() => client.post<SpaceResponse>(`/v1/spaces/${spaceId}/archive`))
}

/**
 * The same for a group that is a member of this space — behind the same threshold as
 * the member list itself.
 */
export async function getSpaceGroupMembers(
  spaceId: string,
  groupId: string,
  offset = 0,
  limit = 50,
): Promise<GroupMemberDisclosureResponse> {
  return apiRequest(() =>
    client.get<GroupMemberDisclosureResponse>(
      `/v1/spaces/${spaceId}/members/groups/${groupId}/members`,
      { params: { offset, limit } },
    ),
  )
}

/**
 * The derivation on a space. Without `userId` it concerns the own person; with `userId`
 * a member, and that is reserved for those who manage the membership here.
 */
export async function getSpaceAccessDerivation(
  spaceId: string,
  userId?: string,
): Promise<SpaceAccessDerivationResponse> {
  return apiRequest(() =>
    client.get<SpaceAccessDerivationResponse>(
      `/v1/spaces/${spaceId}/access-derivation`,
      userId ? { params: { userId } } : undefined,
    ),
  )
}
