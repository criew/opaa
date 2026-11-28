import { create } from 'zustand'
import type { AssetGrantRequest, AssetGrantResponse, AssetType } from '@/shared/api/types'
import { getAssetGrants, revokeAssetGrant, upsertAssetGrant } from '../api/assetApi'
import { currentSessionEpoch, isStaleSessionEpoch } from '@/shared/session/sessionEpoch'
import { registerSessionStore } from '@/shared/session/resettableStores'
import { errorMessage } from '@/shared/utils/errorMessage'

/** The key of one asset's grant list: an asset id alone is not unique across asset types. */
export function assetKey(assetType: AssetType, assetId: string): string {
  return `${assetType}:${assetId}`
}

interface GrantState {
  grantsByAsset: Record<string, AssetGrantResponse[]>
  isLoading: boolean
  error: string | null
  reset: () => void
  loadGrants: (assetType: AssetType, assetId: string) => Promise<void>
  upsertExistingGrant: (
    assetType: AssetType,
    assetId: string,
    request: AssetGrantRequest,
  ) => Promise<void>
  revokeExistingGrant: (assetType: AssetType, assetId: string, grantId: string) => Promise<void>
}

// The upsert is idempotent per subject: a grant with a known id replaces its row, a new one is
// appended.
function mergeGrant(
  existing: AssetGrantResponse[],
  updated: AssetGrantResponse,
): AssetGrantResponse[] {
  const index = existing.findIndex((grant) => grant.id === updated.id)
  if (index === -1) {
    return [...existing, updated]
  }
  const next = [...existing]
  next[index] = updated
  return next
}

export const useGrantStore = create<GrantState>((set, get) => ({
  grantsByAsset: {},
  isLoading: false,
  error: null,

  reset: () => set({ grantsByAsset: {}, isLoading: false, error: null }),

  loadGrants: async (assetType: AssetType, assetId: string) => {
    // A response arriving after a logout (resetAllStores) skips its write-back.
    const sessionEpoch = currentSessionEpoch()
    set({ isLoading: true, error: null })
    try {
      const grants = await getAssetGrants(assetType, assetId)
      if (isStaleSessionEpoch(sessionEpoch)) return
      set({
        grantsByAsset: { ...get().grantsByAsset, [assetKey(assetType, assetId)]: grants },
        isLoading: false,
      })
    } catch (err) {
      if (isStaleSessionEpoch(sessionEpoch)) return
      const message = errorMessage(err, 'Berechtigungen konnten nicht geladen werden')
      set({ error: message, isLoading: false })
    }
  },

  upsertExistingGrant: async (
    assetType: AssetType,
    assetId: string,
    request: AssetGrantRequest,
  ) => {
    const sessionEpoch = currentSessionEpoch()
    const updated = await upsertAssetGrant(assetType, assetId, request)
    if (isStaleSessionEpoch(sessionEpoch)) return
    const key = assetKey(assetType, assetId)
    const existing = get().grantsByAsset[key] ?? []
    set({ grantsByAsset: { ...get().grantsByAsset, [key]: mergeGrant(existing, updated) } })
  },

  revokeExistingGrant: async (assetType: AssetType, assetId: string, grantId: string) => {
    const sessionEpoch = currentSessionEpoch()
    await revokeAssetGrant(assetType, assetId, grantId)
    if (isStaleSessionEpoch(sessionEpoch)) return
    const key = assetKey(assetType, assetId)
    const existing = get().grantsByAsset[key] ?? []
    set({
      grantsByAsset: {
        ...get().grantsByAsset,
        [key]: existing.filter((grant) => grant.id !== grantId),
      },
    })
  },
}))

registerSessionStore(useGrantStore)
