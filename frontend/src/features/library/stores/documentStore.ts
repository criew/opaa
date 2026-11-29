import { create } from 'zustand'
import {
  bulkDeleteLibraryDocuments,
  createLibraryFolder,
  deleteLibraryDocument,
  deleteLibraryFolder,
  renameLibraryFolder,
  uploadDocument as uploadDocumentRequest,
} from '../api/libraryApi'
import { currentSessionEpoch, isStaleSessionEpoch } from '@/shared/session/sessionEpoch'
import { registerSessionStore } from '@/shared/session/resettableStores'
import { errorMessage } from '@/shared/utils/errorMessage'
import {
  latestRequestByLibrary,
  pollIntervalIds,
  reloadCurrentPage,
  runLoadDocuments,
} from './documentListLoading'
import {
  clearRunCount,
  lastCountStartByLibrary,
  refreshStatusCounts,
  RUN_COUNT_INTERVAL_MS,
  runCountTimeoutIds,
} from './documentStatusCounts'
import type { DocumentState } from './documentStoreTypes'
import { MAX_RATE_LIMIT_WAIT_SECONDS, rateLimitWaitSeconds, waitUnlessAborted } from './uploadRetry'

export { DEFAULT_PAGE_SIZE } from './documentStoreTypes'
export type { DocumentPageState, DocumentStatusCounts } from './documentStoreTypes'

export const useDocumentStore = create<DocumentState>((set, get) => ({
  documentsByLibrary: {},
  pageStateByLibrary: {},
  foldersByLibrary: {},
  breadcrumbByLibrary: {},
  statusCountsByLibrary: {},
  isLoading: false,
  error: null,
  folderNotFoundMessage: null,
  pollingStoppedMessage: null,
  folderError: null,
  uploadErrors: [],
  deleteError: null,
  isUploading: false,
  uploadWaitSeconds: null,

  reset: () => {
    Object.keys(pollIntervalIds).forEach((libraryId) => get().stopPolling(libraryId))
    Object.keys(latestRequestByLibrary).forEach((libraryId) => {
      delete latestRequestByLibrary[libraryId]
    })
    Object.keys(lastCountStartByLibrary).forEach((libraryId) => {
      delete lastCountStartByLibrary[libraryId]
    })
    Object.keys(runCountTimeoutIds).forEach(clearRunCount)
    set({
      documentsByLibrary: {},
      pageStateByLibrary: {},
      foldersByLibrary: {},
      breadcrumbByLibrary: {},
      statusCountsByLibrary: {},
      isLoading: false,
      error: null,
      folderNotFoundMessage: null,
      pollingStoppedMessage: null,
      folderError: null,
      uploadErrors: [],
      deleteError: null,
      isUploading: false,
      uploadWaitSeconds: null,
    })
  },

  loadDocuments: async (libraryId, options) => {
    await runLoadDocuments(libraryId, options, set, get, { isFolderFallbackRetry: false })
  },

  loadStatusCounts: async (libraryId) => {
    await refreshStatusCounts(libraryId, set, get)
  },

  refreshStatusCountsDuringRun: async (libraryId) => {
    const lastStart = lastCountStartByLibrary[libraryId]
    const wait = lastStart === undefined ? 0 : lastStart + RUN_COUNT_INTERVAL_MS - Date.now()
    if (wait <= 0) {
      await refreshStatusCounts(libraryId, set, get)
    } else if (runCountTimeoutIds[libraryId] === undefined) {
      runCountTimeoutIds[libraryId] = setTimeout(
        () => void refreshStatusCounts(libraryId, set, get),
        wait,
      )
    }
  },

  stopRunCounting: (libraryId) => {
    clearRunCount(libraryId)
  },

  uploadNewDocument: async (
    libraryId: string,
    file: File,
    folderPath?: string,
    signal?: AbortSignal,
  ) => {
    const sessionEpoch = currentSessionEpoch()
    const folderId = get().pageStateByLibrary[libraryId]?.folderId ?? null
    set({ isUploading: true })
    try {
      // Uploads land in the open folder; folderPath is relative to it, and the backend creates its
      // intermediate folders idempotently, so a dropped folder tree shares one folder chain.
      // Past the rate limit or a full queue the same file waits and is resent. Every try belongs to
      // the starting session; an abort (signal) only ends a wait and counts that file as refused.
      let waitedSeconds = 0
      for (;;) {
        if (isStaleSessionEpoch(sessionEpoch)) return
        try {
          await uploadDocumentRequest(libraryId, file, folderId, folderPath)
          break
        } catch (err) {
          const seconds = rateLimitWaitSeconds(err)
          if (
            seconds === null ||
            waitedSeconds + seconds > MAX_RATE_LIMIT_WAIT_SECONDS ||
            isStaleSessionEpoch(sessionEpoch) ||
            signal?.aborted
          ) {
            throw err
          }
          set({ uploadWaitSeconds: seconds })
          const waitedOut = await waitUnlessAborted(seconds * 1000, signal)
          if (isStaleSessionEpoch(sessionEpoch)) return
          set({ uploadWaitSeconds: null })
          if (!waitedOut) throw err
          waitedSeconds += seconds
        }
      }
      if (isStaleSessionEpoch(sessionEpoch)) return
      set({ isUploading: false })
    } catch (err) {
      if (isStaleSessionEpoch(sessionEpoch)) throw err
      const rawMessage = errorMessage(err, 'Datei konnte nicht hochgeladen werden')
      // Names the file, with folderPath, beside the backend's reason: two same-named files from
      // different subfolders must yield distinct messages (they are also React keys).
      const fileLabel = folderPath ? `${folderPath}/${file.name}` : file.name
      const message = `${rawMessage} (Datei: ${fileLabel})`
      set({
        uploadErrors: [...get().uploadErrors, message],
        isUploading: false,
        uploadWaitSeconds: null,
      })
      throw err
    }
    // Only the server knows whether the new document lands on the current page or search.
    await reloadCurrentPage(libraryId, get)
  },

  createFolder: async (libraryId: string, name: string, parentFolderId?: string | null) => {
    const sessionEpoch = currentSessionEpoch()
    // Under the folder being browsed unless the caller passes parentFolderId.
    const parent =
      parentFolderId !== undefined
        ? parentFolderId
        : (get().pageStateByLibrary[libraryId]?.folderId ?? null)
    try {
      await createLibraryFolder(libraryId, { name, parentFolderId: parent })
    } catch (err) {
      if (isStaleSessionEpoch(sessionEpoch)) throw err
      const message = errorMessage(err, 'Ordner konnte nicht angelegt werden')
      set({ folderError: message })
      throw err
    }
    if (isStaleSessionEpoch(sessionEpoch)) return
    set({ folderError: null })
    await reloadCurrentPage(libraryId, get)
  },

  renameFolder: async (libraryId: string, folderId: string, name: string) => {
    const sessionEpoch = currentSessionEpoch()
    try {
      await renameLibraryFolder(libraryId, folderId, { name })
    } catch (err) {
      if (isStaleSessionEpoch(sessionEpoch)) throw err
      const message = errorMessage(err, 'Ordner konnte nicht umbenannt werden')
      set({ folderError: message })
      throw err
    }
    if (isStaleSessionEpoch(sessionEpoch)) return
    set({ folderError: null })
    await reloadCurrentPage(libraryId, get)
  },

  removeFolder: async (libraryId: string, folderId: string) => {
    const sessionEpoch = currentSessionEpoch()
    try {
      await deleteLibraryFolder(libraryId, folderId)
    } catch (err) {
      if (isStaleSessionEpoch(sessionEpoch)) throw err
      const message = errorMessage(err, 'Ordner konnte nicht gelöscht werden')
      set({ folderError: message })
      throw err
    }
    if (isStaleSessionEpoch(sessionEpoch)) return
    set({ folderError: null })
    await reloadCurrentPage(libraryId, get)
  },

  reportUploadError: (message: string) => {
    set({ uploadErrors: [...get().uploadErrors, message] })
  },

  removeDocument: async (libraryId: string, documentId: string) => {
    const sessionEpoch = currentSessionEpoch()
    try {
      await deleteLibraryDocument(libraryId, documentId)
    } catch (err) {
      if (isStaleSessionEpoch(sessionEpoch)) throw err
      const message = errorMessage(err, 'Dokument konnte nicht gelöscht werden')
      set({ deleteError: message })
      throw err
    }
    if (isStaleSessionEpoch(sessionEpoch)) return
    set({ deleteError: null })
    // Reloads instead of filtering locally, so totalElements and neighbouring pages stay right; an
    // emptied page steps back to one with content.
    await reloadCurrentPage(libraryId, get)
    const pageState = get().pageStateByLibrary[libraryId]
    const stillEmpty = (get().documentsByLibrary[libraryId] ?? []).length === 0
    if (stillEmpty && pageState && pageState.page > 0) {
      await get().loadDocuments(libraryId, { page: pageState.page - 1 })
    }
  },

  removeDocuments: async (libraryId: string, documentIds: string[]) => {
    const sessionEpoch = currentSessionEpoch()
    let result
    try {
      result = await bulkDeleteLibraryDocuments(libraryId, documentIds)
    } catch (err) {
      if (isStaleSessionEpoch(sessionEpoch)) throw err
      const message = errorMessage(err, 'Dokumente konnten nicht gelöscht werden')
      set({ deleteError: message })
      throw err
    }
    if (isStaleSessionEpoch(sessionEpoch)) return result
    set({ deleteError: null })
    // As in removeDocument: reload, and step back from an emptied page.
    await reloadCurrentPage(libraryId, get)
    const pageState = get().pageStateByLibrary[libraryId]
    const stillEmpty = (get().documentsByLibrary[libraryId] ?? []).length === 0
    if (stillEmpty && pageState && pageState.page > 0) {
      await get().loadDocuments(libraryId, { page: pageState.page - 1 })
    }
    return result
  },

  clearUploadErrors: () => set({ uploadErrors: [] }),
  clearDeleteError: () => set({ deleteError: null }),
  clearFolderError: () => set({ folderError: null }),
  clearFolderNotFoundMessage: () => set({ folderNotFoundMessage: null }),

  stopPolling: (libraryId: string) => {
    const intervalId = pollIntervalIds[libraryId]
    if (intervalId) {
      clearInterval(intervalId)
      delete pollIntervalIds[libraryId]
    }
  },
}))

registerSessionStore(useDocumentStore)
