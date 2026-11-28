import type {
  GroupDeactivationPreviewResponse,
  GroupListResponse,
  GroupMemberResponse,
  GroupResponse,
  GroupStewardResponse,
} from '@/shared/api/types'
import { apiClient as client, apiRequest } from '@/shared/api/api'

export async function getGroups(): Promise<GroupListResponse[]> {
  return apiRequest(() => client.get<GroupListResponse[]>('/v1/admin/groups'))
}

export async function getGroup(groupId: string): Promise<GroupResponse> {
  return apiRequest(() => client.get<GroupResponse>(`/v1/groups/${groupId}`))
}

/** What a new group starts with besides its name - everything unset means the defaults. */
export interface GroupCreationOptions {
  releasedForUse?: boolean
  protectedGroup?: boolean
  stewardIds?: string[]
}

export async function createGroup(
  name: string,
  description: string,
  options: GroupCreationOptions = {},
): Promise<GroupResponse> {
  return apiRequest(() =>
    client.post<GroupResponse>('/v1/groups', {
      name,
      description,
      ...options,
    }),
  )
}

export async function updateGroup(
  groupId: string,
  name: string,
  description: string,
): Promise<GroupResponse> {
  return apiRequest(() =>
    client.put<GroupResponse>(`/v1/groups/${groupId}`, {
      name,
      description,
    }),
  )
}

export async function deleteGroup(groupId: string): Promise<void> {
  await apiRequest(() => client.delete(`/v1/groups/${groupId}`))
}

/**
 * The member list of a group. For the system administration without its own responsibility the
 * retrieval is an audit event (ADR-0036, Entscheidung 9) and this its only path to the names -
 * {@link getGroup} does not return the list to it.
 */
export async function listGroupMembers(groupId: string): Promise<GroupMemberResponse[]> {
  return apiRequest(() => client.get<GroupMemberResponse[]>(`/v1/groups/${groupId}/members`))
}

export async function addGroupMember(
  groupId: string,
  userId: string,
): Promise<GroupMemberResponse> {
  return apiRequest(() =>
    client.post<GroupMemberResponse>(`/v1/groups/${groupId}/members`, {
      userId,
    }),
  )
}

export async function removeGroupMember(groupId: string, userId: string): Promise<void> {
  await apiRequest(() => client.delete(`/v1/groups/${groupId}/members/${userId}`))
}

/**
 * The internal groups the own account is responsible for - the basis of
 * „Meine Gruppen". Deliberately separate from `getMyGroups` (`@/features/principal`): being
 * responsible does not mean being a member.
 */
export async function getMyStewardedGroups(): Promise<GroupListResponse[]> {
  return apiRequest(() => client.get<GroupListResponse[]>('/v1/me/stewarded-groups'))
}

export async function appointGroupSteward(
  groupId: string,
  userId: string,
): Promise<GroupStewardResponse> {
  return apiRequest(() =>
    client.post<GroupStewardResponse>(`/v1/groups/${groupId}/stewards`, {
      userId,
    }),
  )
}

export async function dismissGroupSteward(groupId: string, userId: string): Promise<void> {
  await apiRequest(() => client.delete(`/v1/groups/${groupId}/stewards/${userId}`))
}

export async function setGroupRelease(
  groupId: string,
  releasedForUse: boolean,
): Promise<GroupResponse> {
  return apiRequest(() =>
    client.put<GroupResponse>(`/v1/groups/${groupId}/release`, {
      releasedForUse,
    }),
  )
}

/**
 * What deactivating (or reactivating) an internal group affects, counted - the numbers of the
 * confirmation (ADR-0036, Entscheidung 14). Also names the reason why the group cannot be
 * deactivated right now.
 */
export async function getGroupDeactivationPreview(
  groupId: string,
): Promise<GroupDeactivationPreviewResponse> {
  return apiRequest(() =>
    client.get<GroupDeactivationPreviewResponse>(`/v1/groups/${groupId}/deactivation`),
  )
}

export async function setGroupDeactivation(
  groupId: string,
  deactivated: boolean,
): Promise<GroupResponse> {
  return apiRequest(() =>
    client.put<GroupResponse>(`/v1/groups/${groupId}/deactivation`, {
      deactivated,
    }),
  )
}

export async function setGroupProtection(
  groupId: string,
  protectedGroup: boolean,
): Promise<GroupResponse> {
  return apiRequest(() =>
    client.put<GroupResponse>(`/v1/groups/${groupId}/protection`, {
      protectedGroup,
    }),
  )
}
