import { create } from 'zustand'
import type { BrandingResponse, BrandingUpdateRequest } from '../api/types'
import type { BrandingImageSlot } from './brandingApi'
import {
  deleteBrandingImage,
  getBranding,
  updateBranding,
  uploadBrandingImage,
} from './brandingApi'
import { errorMessage } from '@/shared/utils/errorMessage'

/**
 * What an operator may upload, in the order the branding form shows it. `maxBytes`
 * mirrors `BrandingImageKind` in the backend - rejected there too, just less pleasantly.
 */
export const BRANDING_IMAGES = {
  logo: { slot: 'logo', label: 'Logo', maxBytes: 512 * 1024 },
  loginLogo: { slot: 'login-logo', label: 'Logo der Anmeldeseite', maxBytes: 512 * 1024 },
  loginBackground: {
    slot: 'login-background',
    label: 'Hintergrundbild der Anmeldeseite',
    maxBytes: 2 * 1024 * 1024,
  },
} as const satisfies Record<string, { slot: BrandingImageSlot; label: string; maxBytes: number }>

export type BrandingImageKind = keyof typeof BRANDING_IMAGES

/**
 * The OPAA standard (`io.opaa.branding.BrandingDefaults`), a literal so it renders on first paint
 * and when the request fails. The backend fills gaps itself; this is only for no response.
 */
const AI_NOTICE_DEFAULT =
  'Antworten werden von einer KI erzeugt und können Fehler enthalten. ' +
  'Prüfen Sie wichtige Angaben anhand der Belege.'

export const OPAA_BRANDING: BrandingResponse = {
  productName: 'opaa',
  claim: 'opaa weiß, was war, und hilft bei dem, was kommt.',
  aiNotice: AI_NOTICE_DEFAULT,
  aiNoticeDefault: AI_NOTICE_DEFAULT,
  primaryColor: '#0055A4',
}

interface BrandingState {
  branding: BrandingResponse
  /** False until the first load attempt has settled - see `loadBranding`. */
  isLoaded: boolean
  isSaving: boolean
  error: string | null
  loadBranding: () => Promise<void>
  saveBranding: (request: BrandingUpdateRequest) => Promise<void>
  saveImage: (kind: BrandingImageKind, file: File) => Promise<void>
  removeImage: (kind: BrandingImageKind) => Promise<void>
  clearError: () => void
}

export const useBrandingStore = create<BrandingState>((set) => ({
  branding: OPAA_BRANDING,
  isLoaded: false,
  isSaving: false,
  error: null,

  /**
   * Loads the operator's branding and never surfaces an error: on failure {@link OPAA_BRANDING}
   * stays and the store is marked loaded. No session-epoch guard: runs before sign-in and is not
   * user-scoped.
   */
  loadBranding: async () => {
    try {
      set({ branding: await getBranding(), isLoaded: true })
    } catch {
      set({ isLoaded: true })
    }
  },

  saveBranding: async (request: BrandingUpdateRequest) => {
    set({ isSaving: true, error: null })
    try {
      set({ branding: await updateBranding(request), isSaving: false })
    } catch (err) {
      const message = errorMessage(err, 'Branding konnte nicht gespeichert werden')
      set({ error: message, isSaving: false })
      throw err
    }
  },

  saveImage: async (kind: BrandingImageKind, file: File) => {
    const { slot, label } = BRANDING_IMAGES[kind]
    set({ isSaving: true, error: null })
    try {
      set({ branding: await uploadBrandingImage(slot, file), isSaving: false })
    } catch (err) {
      const message = errorMessage(err, `${label} konnte nicht gespeichert werden`)
      set({ error: message, isSaving: false })
      throw err
    }
  },

  removeImage: async (kind: BrandingImageKind) => {
    const { slot, label } = BRANDING_IMAGES[kind]
    set({ isSaving: true, error: null })
    try {
      set({ branding: await deleteBrandingImage(slot), isSaving: false })
    } catch (err) {
      const message = errorMessage(err, `${label} konnte nicht entfernt werden`)
      set({ error: message, isSaving: false })
      throw err
    }
  },

  clearError: () => set({ error: null }),
}))
