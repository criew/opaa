import type {
  AssetGrantRequest,
  AssetGrantResponse,
  AssetOwnershipTransferRequest,
  GroupMemberDisclosureResponse,
  AssetAccessDerivationResponse,
  AssetSpaceAssociationListResponse,
  AssetType,
  SpaceAssetAssociationListResponse,
  SpaceAssetAssociationResponse,
} from '@/shared/api/types'
import { apiClient as client, apiRequest } from '@/shared/api/api'

// the space's own view of its associated assets, of every type. For a plain MEMBER, filtered
// server-side to what they may themselves read - two members of the same space can see different
// lists. For a CURATOR/ADMIN/owner, unfiltered - see SpaceAssetAssociationListResponse's own
// description. hasAssociations is a count-free state field, independent of items, that
// distinguishes "no curation at all" from "curated, but nothing the caller may read".
export async function getSpaceAssetAssociations(
  spaceId: string,
): Promise<SpaceAssetAssociationListResponse> {
  return apiRequest(() =>
    client.get<SpaceAssetAssociationListResponse>(`/v1/spaces/${spaceId}/assets`),
  )
}

export async function associateSpaceAsset(
  spaceId: string,
  assetType: AssetType,
  assetId: string,
): Promise<SpaceAssetAssociationResponse> {
  return apiRequest(() =>
    client.post<SpaceAssetAssociationResponse>(`/v1/spaces/${spaceId}/assets`, {
      assetType,
      assetId,
    }),
  )
}

export async function detachSpaceAsset(spaceId: string, assetId: string): Promise<void> {
  await apiRequest(() => client.delete(`/v1/spaces/${spaceId}/assets/${assetId}`))
}

// the "Zuordnungen" of an asset (requires VIEWER or above). From MANAGER on it is never filtered
// by the caller's own space membership; below it a PRIVATE space the caller does not belong to is
// only counted in hiddenCount.
export async function getAssetSpaceAssociations(
  assetType: AssetType,
  assetId: string,
): Promise<AssetSpaceAssociationListResponse> {
  return apiRequest(() =>
    client.get<AssetSpaceAssociationListResponse>(`/v1/assets/${assetType}/${assetId}/spaces`),
  )
}

/**
 * The members of a group that was granted a right on this library. What
 * the response withholds and why is stated on the schema `GroupMemberDisclosureResponse`; what
 * the rule refuses answers „nicht gefunden".
 */
export async function getGrantedGroupMembers(
  assetType: AssetType,
  assetId: string,
  groupId: string,
  offset = 0,
  limit = 50,
): Promise<GroupMemberDisclosureResponse> {
  return apiRequest(() =>
    client.get<GroupMemberDisclosureResponse>(
      `/v1/assets/${assetType}/${assetId}/grants/groups/${groupId}/members`,
      { params: { offset, limit } },
    ),
  )
}

/**
 * The caller's own derivation on an asset: every own path to the effective role, without
 * delegation, without log, without naming a member of a group.
 */
export async function getAssetAccessDerivation(
  assetType: AssetType,
  assetId: string,
): Promise<AssetAccessDerivationResponse> {
  return apiRequest(() =>
    client.get<AssetAccessDerivationResponse>(
      `/v1/assets/${assetType}/${assetId}/access-derivation`,
    ),
  )
}

export async function getAssetGrants(
  assetType: AssetType,
  assetId: string,
): Promise<AssetGrantResponse[]> {
  return apiRequest(() =>
    client.get<AssetGrantResponse[]>(`/v1/assets/${assetType}/${assetId}/grants`),
  )
}

export async function upsertAssetGrant(
  assetType: AssetType,
  assetId: string,
  request: AssetGrantRequest,
): Promise<AssetGrantResponse> {
  return apiRequest(() =>
    client.post<AssetGrantResponse>(`/v1/assets/${assetType}/${assetId}/grants`, request),
  )
}

export async function revokeAssetGrant(
  assetType: AssetType,
  assetId: string,
  grantId: string,
): Promise<void> {
  await apiRequest(() => client.delete(`/v1/assets/${assetType}/${assetId}/grants/${grantId}`))
}

/**
 * Hands exactly this one object over to another responsible party — unlike the
 * transfer of all effects of a person or group that `permissionTransferApi` performs.
 */
export async function transferAssetOwnership(
  assetType: AssetType,
  assetId: string,
  request: AssetOwnershipTransferRequest,
): Promise<void> {
  await apiRequest(() =>
    client.post(`/v1/assets/${assetType}/${assetId}/transfer-ownership`, request),
  )
}

/** Marks a readable asset as one of the caller's own favorites (ADR-0039, Entscheidung 7). */
export async function markAssetFavorite(assetType: AssetType, assetId: string): Promise<void> {
  await apiRequest(() => client.put(`/v1/assets/${assetType}/${assetId}/favorite`))
}

/** Removes the caller's own favorite mark; always possible, whatever the asset's state. */
export async function unmarkAssetFavorite(assetType: AssetType, assetId: string): Promise<void> {
  await apiRequest(() => client.delete(`/v1/assets/${assetType}/${assetId}/favorite`))
}
