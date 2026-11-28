import { create } from 'zustand'
import type {
  BulkDocumentDeleteResponse,
  DocumentStatus,
  LibraryDocumentResponse,
  LibraryFolderBreadcrumbItem,
  LibraryFolderListItem,
} from '@/shared/api/types'
import {
  bulkDeleteLibraryDocuments,
  countLibraryDocuments,
  createLibraryFolder,
  deleteLibraryDocument,
  deleteLibraryFolder,
  getLibraryDocuments,
  renameLibraryFolder,
  uploadDocument as uploadDocumentRequest,
} from '../api/libraryApi'
import { currentSessionEpoch, isStaleSessionEpoch } from '@/shared/session/sessionEpoch'
import { apiErrorStatus } from '@/shared/api/apiErrorDetails'
import { retryAfterSecondsOf } from '@/shared/session/authApi'
import { registerSessionStore } from '@/shared/session/resettableStores'
import { errorMessage } from '@/shared/utils/errorMessage'

// Only a real 404 (unknown/foreign folderId, ADR-0020) counts; any other failure must surface as
// a normal error instead of bouncing the caller back to the library's root.
function isNotFoundError(err: unknown): boolean {
  return apiErrorStatus(err) === 404
}

/**
 * The seconds a refused upload waits before resending: the `Retry-After` of a 429 (rate limit or
 * full processing queue), clamped to 1..60; null for any other failure.
 */
function rateLimitWaitSeconds(err: unknown): number | null {
  if (apiErrorStatus(err) !== 429) return null
  return Math.min(Math.max(retryAfterSecondsOf(err) ?? 1, 1), 60)
}

/** Total 429 wait per file before the refusal counts as its error. */
const MAX_RATE_LIMIT_WAIT_SECONDS = 300

/** Resolves after `ms`, or as soon as `signal` aborts; true when the full time passed. */
function waitUnlessAborted(ms: number, signal?: AbortSignal): Promise<boolean> {
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve(false)
      return
    }
    const onAbort = () => {
      clearTimeout(timer)
      resolve(false)
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve(true)
    }, ms)
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

const POLL_INTERVAL_MS = 3000
const POLLING_STOPPED_MESSAGE =
  'Die Dokumentliste wird nicht mehr automatisch aktualisiert, weil der Abruf fehlgeschlagen ist.'
export const DEFAULT_PAGE_SIZE = 20

// The paging/search state a library's list was last loaded with, so poll ticks and refreshes after
// a change re-fetch the view the user is looking at.
export interface DocumentPageState {
  page: number
  size: number
  q: string
  totalElements: number
  // The folder being browsed (ADR-0020); null means the library's root, as in the backend.
  folderId: string | null
  // Pflege-Anker filter: a core field key whose empty documents are listed, or null. Like q, it
  // makes the list bibliotheksweit.
  missingMetadataField: string | null
  // Status filter; also a bibliotheksweit list of document rows.
  status: DocumentStatus | null
}

/** How many document rows of a library are in each state, attachments counted on their own. */
export type DocumentStatusCounts = Record<DocumentStatus, number>

const COUNTED_STATUSES: DocumentStatus[] = ['FAILED', 'PENDING', 'INDEXED']

// A moving connector run recounts at most this often per library (one request per state).
const RUN_COUNT_INTERVAL_MS = 10_000

const defaultPageState: DocumentPageState = {
  page: 0,
  size: DEFAULT_PAGE_SIZE,
  q: '',
  totalElements: 0,
  folderId: null,
  missingMetadataField: null,
  status: null,
}

interface DocumentState {
  documentsByLibrary: Record<string, LibraryDocumentResponse[]>
  pageStateByLibrary: Record<string, DocumentPageState>
  // Subfolders and breadcrumb of the requested folder; both empty at the root and during a search,
  // which is always bibliotheksweit (ADR-0020, Entscheidung 4).
  foldersByLibrary: Record<string, LibraryFolderListItem[]>
  breadcrumbByLibrary: Record<string, LibraryFolderBreadcrumbItem[]>
  // Refreshed after every change to the documents, when a polled document leaves PENDING and while
  // a connector run moves; not on paging or searching. Absent during the first count, null when it
  // failed.
  statusCountsByLibrary: Record<string, DocumentStatusCounts | null>
  isLoading: boolean
  error: string | null
  // Set instead of `error` when the requested folder is unknown/foreign (404): loadDocuments falls
  // back to the root and shows this hint, so a stale deep link recovers into a valid view.
  folderNotFoundMessage: string | null
  // Set when a poll tick failed and automatic refresh stopped; cleared by the next foreground load.
  pollingStoppedMessage: string | null
  folderError: string | null
  // One message per failed file of a batch, so outcomes do not overwrite each other. The caller
  // clears it when starting a new batch, not uploadNewDocument.
  uploadErrors: string[]
  deleteError: string | null
  isUploading: boolean
  // Seconds the running upload waits out a 429 before resending; null while not waiting.
  uploadWaitSeconds: number | null

  reset: () => void
  loadDocuments: (
    libraryId: string,
    options?: {
      page?: number
      size?: number
      q?: string
      folderId?: string | null
      missingMetadataField?: string | null
      status?: DocumentStatus | null
    },
  ) => Promise<void>
  /** Counts the library's document rows per state; a failure leaves the last counts. */
  loadStatusCounts: (libraryId: string) => Promise<void>
  /**
   * Counts anew for a step of a running connector run. Within RUN_COUNT_INTERVAL_MS of the
   * library's last count it counts once at the end of that interval instead.
   */
  refreshStatusCountsDuringRun: (libraryId: string) => Promise<void>
  /** Drops the follow-up count refreshStatusCountsDuringRun scheduled for the library. */
  stopRunCounting: (libraryId: string) => void
  /**
   * Uploads one file into the open folder. A 429 is waited out (Retry-After) and the same file
   * sent again; an abort of `signal` ends such a wait, and the file counts as refused.
   */
  uploadNewDocument: (
    libraryId: string,
    file: File,
    folderPath?: string,
    signal?: AbortSignal,
  ) => Promise<void>
  removeDocument: (libraryId: string, documentId: string) => Promise<void>
  /** Deletes the chosen documents; the per-id outcome, or undefined after a session change. */
  removeDocuments: (
    libraryId: string,
    documentIds: string[],
  ) => Promise<BulkDocumentDeleteResponse | undefined>
  createFolder: (libraryId: string, name: string, parentFolderId?: string | null) => Promise<void>
  renameFolder: (libraryId: string, folderId: string, name: string) => Promise<void>
  removeFolder: (libraryId: string, folderId: string) => Promise<void>
  // Appends a batch-level message that names no single file (e.g. files skipped client-side).
  reportUploadError: (message: string) => void
  clearUploadErrors: () => void
  clearDeleteError: () => void
  clearFolderError: () => void
  clearFolderNotFoundMessage: () => void
  stopPolling: (libraryId: string) => void
}

const pollIntervalIds: Record<string, ReturnType<typeof setInterval>> = {}

type LoadOptions = {
  page?: number
  size?: number
  q?: string
  folderId?: string | null
  missingMetadataField?: string | null
  status?: DocumentStatus | null
}

type RequestedPageState = Omit<DocumentPageState, 'totalElements'>

// The newest unsettled list request per library; only it may write back. Its params also fill the
// next request's omitted options, so a page change during a search keeps the requested term.
let loadSequence = 0
const latestRequestByLibrary: Record<string, { sequence: number; params: RequestedPageState }> = {}

function isLatestRequest(libraryId: string, sequence: number): boolean {
  return latestRequestByLibrary[libraryId]?.sequence === sequence
}

function settleRequest(libraryId: string, sequence: number) {
  if (isLatestRequest(libraryId, sequence)) delete latestRequestByLibrary[libraryId]
}

function hasPendingDocument(documents: LibraryDocumentResponse[] | undefined): boolean {
  return (documents ?? []).some((doc) => doc.status === 'PENDING')
}

/** Whether a document that was PENDING before is now settled (or gone) - the counts moved. */
function pendingSettled(
  before: LibraryDocumentResponse[] | undefined,
  after: LibraryDocumentResponse[],
): boolean {
  const stillPending = new Set(after.filter((doc) => doc.status === 'PENDING').map((doc) => doc.id))
  return (before ?? []).some((doc) => doc.status === 'PENDING' && !stillPending.has(doc.id))
}

// The newest count request per library; an older one never overwrites a newer answer.
let countSequence = 0
const latestCountByLibrary: Record<string, number> = {}
// When the newest count per library started (Date.now()), the base of the run's throttle.
const lastCountStartByLibrary: Record<string, number> = {}
// The follow-up count of a run step that fell within the interval; any newer count replaces it.
const runCountTimeoutIds: Record<string, ReturnType<typeof setTimeout>> = {}

function clearRunCount(libraryId: string) {
  clearTimeout(runCountTimeoutIds[libraryId])
  delete runCountTimeoutIds[libraryId]
}

async function refreshStatusCounts(
  libraryId: string,
  set: (partial: Partial<DocumentState>) => void,
  get: () => DocumentState,
) {
  const sessionEpoch = currentSessionEpoch()
  const sequence = ++countSequence
  latestCountByLibrary[libraryId] = sequence
  lastCountStartByLibrary[libraryId] = Date.now()
  clearRunCount(libraryId)
  try {
    const numbers = await Promise.all(
      COUNTED_STATUSES.map((status) => countLibraryDocuments(libraryId, status)),
    )
    if (isStaleSessionEpoch(sessionEpoch) || latestCountByLibrary[libraryId] !== sequence) return
    const counts = Object.fromEntries(
      COUNTED_STATUSES.map((status, index) => [status, numbers[index]]),
    ) as DocumentStatusCounts
    set({ statusCountsByLibrary: { ...get().statusCountsByLibrary, [libraryId]: counts } })
  } catch {
    // Earlier counts stay on failure; a failed first count is recorded as such.
    if (isStaleSessionEpoch(sessionEpoch) || latestCountByLibrary[libraryId] !== sequence) return
    if (get().statusCountsByLibrary[libraryId] === undefined) {
      set({ statusCountsByLibrary: { ...get().statusCountsByLibrary, [libraryId]: null } })
    }
  }
}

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

// The implementation of loadDocuments, outside the store so the folder-not-found fallback can
// recurse with isFolderFallbackRetry=true without clearing folderNotFoundMessage. A background
// load (poll tick) leaves isLoading and error alone; on failure it stops polling and sets
// pollingStoppedMessage.
async function runLoadDocuments(
  libraryId: string,
  options: LoadOptions | undefined,
  set: (partial: Partial<DocumentState>) => void,
  get: () => DocumentState,
  mode: { isFolderFallbackRetry: boolean; background?: boolean },
) {
  // Captured before the await: a response after a logout (resetAllStores) neither writes back nor
  // starts polling.
  const sessionEpoch = currentSessionEpoch()
  const previous: RequestedPageState =
    latestRequestByLibrary[libraryId]?.params ??
    get().pageStateByLibrary[libraryId] ??
    defaultPageState
  const page = options?.page ?? previous.page
  const size = options?.size ?? previous.size
  const q = options?.q ?? previous.q
  // An explicit `folderId` key wins, even null (the root); only its absence keeps `previous`.
  const folderId =
    options && Object.prototype.hasOwnProperty.call(options, 'folderId')
      ? (options.folderId ?? null)
      : previous.folderId
  // Same rule as folderId: an explicit null clears the filter.
  const missingMetadataField =
    options && Object.prototype.hasOwnProperty.call(options, 'missingMetadataField')
      ? (options.missingMetadataField ?? null)
      : previous.missingMetadataField
  const status =
    options && Object.prototype.hasOwnProperty.call(options, 'status')
      ? (options.status ?? null)
      : previous.status

  const sequence = ++loadSequence
  latestRequestByLibrary[libraryId] = {
    sequence,
    params: { page, size, q, folderId, missingMetadataField, status },
  }
  if (!mode.background) set({ isLoading: true, error: null })
  try {
    const response = await getLibraryDocuments(libraryId, {
      page,
      size,
      q,
      folderId,
      missingMetadataField,
      status,
    })
    if (isStaleSessionEpoch(sessionEpoch) || !isLatestRequest(libraryId, sequence)) return
    settleRequest(libraryId, sequence)
    const settled = pendingSettled(get().documentsByLibrary[libraryId], response.items)
    set({
      documentsByLibrary: { ...get().documentsByLibrary, [libraryId]: response.items },
      pageStateByLibrary: {
        ...get().pageStateByLibrary,
        [libraryId]: {
          page: response.page,
          size: response.size,
          q,
          totalElements: response.totalElements,
          folderId,
          missingMetadataField,
          status,
        },
      },
      foldersByLibrary: { ...get().foldersByLibrary, [libraryId]: response.folders },
      breadcrumbByLibrary: { ...get().breadcrumbByLibrary, [libraryId]: response.breadcrumb },
      ...(mode.background ? {} : { isLoading: false, pollingStoppedMessage: null }),
      // A new successful load clears the hint, except the fallback retry that produces it.
      ...(mode.isFolderFallbackRetry || mode.background ? {} : { folderNotFoundMessage: null }),
    })
    if (settled) void refreshStatusCounts(libraryId, set, get)
    if (hasPendingDocument(response.items)) {
      startPolling(libraryId, set, get)
    } else {
      get().stopPolling(libraryId)
    }
  } catch (err) {
    if (isStaleSessionEpoch(sessionEpoch) || !isLatestRequest(libraryId, sequence)) return
    settleRequest(libraryId, sequence)
    if (mode.background) {
      get().stopPolling(libraryId)
      set({ pollingStoppedMessage: POLLING_STOPPED_MESSAGE })
      return
    }
    // An unknown/foreign folderId answers 404 (ADR-0020): fall back to the root exactly once
    // (folderId is null on the retry) and let the caller show a recoverable hint. Any other
    // failure surfaces as a normal error.
    if (folderId !== null && isNotFoundError(err)) {
      set({ folderNotFoundMessage: 'Der Ordner wurde nicht gefunden. Zurück zur Wurzelebene.' })
      await runLoadDocuments(libraryId, { ...options, folderId: null, page: 0 }, set, get, {
        isFolderFallbackRetry: true,
      })
      return
    }
    const message = errorMessage(err, 'Dokumente konnten nicht geladen werden')
    set({ error: message, isLoading: false })
  }
}

// Re-fetches the view a library's list shows, so a mutation is followed by server truth. Omitted
// options resolve to the newest requested view, so a reload never reverts a change in flight. A
// mutation may move the status counts too.
async function reloadCurrentPage(libraryId: string, get: () => DocumentState) {
  await Promise.all([get().loadDocuments(libraryId, {}), get().loadStatusCounts(libraryId)])
}

function startPolling(
  libraryId: string,
  set: (partial: Partial<DocumentState>) => void,
  get: () => DocumentState,
) {
  if (pollIntervalIds[libraryId]) return

  // A tick re-requests the newest view. It skips while another request for the library runs: that
  // one refreshes the list, and a later tick would discard its response.
  pollIntervalIds[libraryId] = setInterval(() => {
    if (latestRequestByLibrary[libraryId]) return
    void runLoadDocuments(libraryId, {}, set, get, {
      isFolderFallbackRetry: false,
      background: true,
    })
  }, POLL_INTERVAL_MS)
}
