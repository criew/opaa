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
 * Managed chat models (admin API). Mutations patch `models` from the server's response and never
 * call {@link loadModels}, whose loading state would blank the list.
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
    // Returned to the caller, which re-seeds its draft from it.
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
    // The backend deactivates every other model in the same transaction; so does this update.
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
