import { create } from 'zustand'
import type { MetadataFilterOptionsResponse } from '@/shared/api/types'
import { getMetadataFilterOptions } from '../api/searchApi'
import { isFeatureEnabled } from '@/shared/session/authStore'
import { currentSessionEpoch, isStaleSessionEpoch } from '@/shared/session/sessionEpoch'
import { registerSessionStore } from '@/shared/session/resettableStores'
import { errorMessage } from '@/shared/utils/errorMessage'

export interface MetadataFilterScope {
  chatId: string | null
  /** The space of a chat not yet created; without chat and space the options are empty. */
  spaceId: string | null
  useKnowledge: boolean
  libraryIds: string[]
}

interface MetadataFilterOptionsState {
  /** The options of the scope they were last loaded for, null before the first load. */
  options: MetadataFilterOptionsResponse | null
  /** The scope `options` describes - a component compares it with the current scope before
   * trusting the numbers, exactly like spaceStore's assetAssociationsSpaceId. */
  optionsScopeKey: string | null
  isLoading: boolean
  error: string | null
  loadOptions: (scope: MetadataFilterScope) => Promise<void>
  reset: () => void
}

export function metadataFilterScopeKey(scope: MetadataFilterScope): string {
  return JSON.stringify([
    scope.chatId,
    scope.spaceId,
    scope.useKnowledge,
    [...scope.libraryIds].sort(),
  ])
}

let loadSequence = 0

/**
 * The Füllstand per field and the values occurring in the caller's search scope - loaded
 * from the backend in the caller's own rights context, never computed here. Reloaded whenever the
 * scope changes or the filter popover opens, so the numbers describe the bestand the next
 * question would search.
 */
export const useMetadataFilterOptionsStore = create<MetadataFilterOptionsState>((set) => ({
  options: null,
  optionsScopeKey: null,
  isLoading: false,
  error: null,

  loadOptions: async (scope) => {
    // Without metadata (ADR-0044) the backend offers no filter options; nothing is asked.
    if (!isFeatureEnabled('metadata')) return
    const sessionEpoch = currentSessionEpoch()
    const requestId = ++loadSequence
    set({ isLoading: true, error: null })
    try {
      const options = await getMetadataFilterOptions(scope)
      if (isStaleSessionEpoch(sessionEpoch) || requestId !== loadSequence) return
      set({ options, optionsScopeKey: metadataFilterScopeKey(scope), isLoading: false })
    } catch (err) {
      if (isStaleSessionEpoch(sessionEpoch) || requestId !== loadSequence) return
      const message = errorMessage(err, 'Filteroptionen konnten nicht geladen werden')
      set({ error: message, isLoading: false })
    }
  },

  reset: () => {
    loadSequence++
    set({ options: null, optionsScopeKey: null, isLoading: false, error: null })
  },
}))

registerSessionStore(useMetadataFilterOptionsStore)
