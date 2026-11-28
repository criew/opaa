import { create } from 'zustand'
import type {
  EmbeddingInfoResponse,
  LlmModelRequest,
  LlmModelResponse,
  LlmModelToolCapabilityRequest,
} from '@/shared/api/types'
import {
  activateLlmModel,
  createLlmModel,
  deleteLlmModel,
  getEmbeddingInfo,
  getLlmModels,
  setLlmModelToolCapability,
  updateLlmModel,
} from '../api/modelApi'
import { currentSessionEpoch, isStaleSessionEpoch } from '@/shared/session/sessionEpoch'
import { registerSessionStore } from '@/shared/session/resettableStores'
import { errorMessage } from '@/shared/utils/errorMessage'

interface LlmModelState {
  models: LlmModelResponse[]
  embeddingInfo: EmbeddingInfoResponse | null
  isLoading: boolean
  error: string | null
  reset: () => void
  loadModels: () => Promise<void>
  loadEmbeddingInfo: () => Promise<void>
  createNewModel: (request: LlmModelRequest) => Promise<void>
  updateExistingModel: (modelId: string, request: LlmModelRequest) => Promise<LlmModelResponse>
  deleteExistingModel: (modelId: string) => Promise<void>
  activateExistingModel: (modelId: string) => Promise<void>
  setToolCapability: (modelId: string, request: LlmModelToolCapabilityRequest) => Promise<void>
}

function sortModels(list: LlmModelResponse[]): LlmModelResponse[] {
  return [...list].sort((a, b) => a.displayName.localeCompare(b.displayName))
}

/**
 * Managed chat models (admin API) - list, create, edit, delete, activate.
 *
 * **Mutations patch `models` locally from the server's own response, they never call {@link
 * loadModels} again.** `loadModels` sets `isLoading: true` while it runs, and
 * `LlmModelManagementPage` swaps the whole list for its loading state whenever that flag is
 * set - a full reload after every save, activate or delete would therefore blank the list for a
 * moment, right after the action that caused it. Each mutation below already gets back everything
 * it needs from its own response (or, for delete, needs nothing back at all) to keep `models`
 * correct without paying that price.
 */
export const useLlmModelStore = create<LlmModelState>((set, get) => ({
  models: [],
  embeddingInfo: null,
  isLoading: false,
  error: null,

  reset: () => set({ models: [], embeddingInfo: null, isLoading: false, error: null }),

  loadModels: async () => {
    const sessionEpoch = currentSessionEpoch()
    set({ isLoading: true, error: null })
    try {
      const models = sortModels(await getLlmModels())
      if (isStaleSessionEpoch(sessionEpoch)) return
      set({ models, isLoading: false })
    } catch (err) {
      if (isStaleSessionEpoch(sessionEpoch)) return
      const message = errorMessage(err, 'Modelle konnten nicht geladen werden')
      set({ error: message, isLoading: false })
    }
  },

  loadEmbeddingInfo: async () => {
    const sessionEpoch = currentSessionEpoch()
    try {
      const embeddingInfo = await getEmbeddingInfo()
      if (isStaleSessionEpoch(sessionEpoch)) return
      set({ embeddingInfo })
    } catch (err) {
      if (isStaleSessionEpoch(sessionEpoch)) return
      const message = errorMessage(err, 'Einbettungskonfiguration konnte nicht geladen werden')
      set({ error: message })
    }
  },

  createNewModel: async (request) => {
    const created = await createLlmModel(request)
    set({ models: sortModels([...get().models, created]) })
  },

  updateExistingModel: async (modelId, request) => {
    // Returned directly to the caller, which re-seeds its draft from it - the panel
    // stays open and any visible test result or save confirmation survives the round trip.
    const updated = await updateLlmModel(modelId, request)
    set({
      models: sortModels(get().models.map((m) => (m.id === modelId ? updated : m))),
    })
    return updated
  },

  deleteExistingModel: async (modelId) => {
    await deleteLlmModel(modelId)
    set({ models: get().models.filter((m) => m.id !== modelId) })
  },

  activateExistingModel: async (modelId) => {
    // The response only carries the newly activated model; every other model is deactivated in
    // the same backend transaction (see LlmModelService#activateModel's Javadoc), so the local
    // update mirrors that by turning every other entry's `active` off in the same step.
    const activated = await activateLlmModel(modelId)
    set({
      models: get().models.map((m) => (m.id === modelId ? activated : { ...m, active: false })),
    })
  },

  setToolCapability: async (modelId, request) => {
    const updated = await setLlmModelToolCapability(modelId, request)
    set({ models: get().models.map((m) => (m.id === modelId ? updated : m)) })
  },
}))

registerSessionStore(useLlmModelStore)
